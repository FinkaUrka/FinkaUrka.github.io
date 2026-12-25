/*
 * genre-fps.js: движок жанра «шутер от первого лица» для бесплатных игр Golem (Дима 26.11.2026: бесплатная игра
 * стартует с готовой основы жанра, агент пишет тему, а не игру с нуля; шутер самый частый жанр, часть людей
 * просит именно вид из глаз: «как CS», «как Doom»).
 *
 *   <script src="/lib/golem-kit@1/golem-kit.js"></script> + importmap three
 *   import { fps } from '/lib/golem-kit@1/genre-fps.js'
 *   fps({ theme: { title, lang, style, setting, time, weather, objective, level, hero, weapons, enemies, mix, boss, texts, music, sounds, balance } })
 *
 * Тема проверяется genre-fps-theme.js, уровень genre-fps-level.js (сетка клеток, формы rooms arena streets maze
 * caves или свой план строками), мир genre-fps-world.js (двери, столкновения, лучи), бой genre-fps-sim.js (M.guns и
 * M.balance.meter), враги genre-fps-ai.js, цель genre-fps-goal.js, сцена genre-fps-stage.js и вид genre-fps-view.js
 * (look3d), экран боя genre-fps-hud.js, бот genre-fps-bot.js. Время суток и погода из genre-behind-sky.js.
 * Здесь: ввод (мышь с захватом указателя, клавиши, телефон: левый стик, правая половина экрана для обзора, кнопки
 * огня, прыжка и перезарядки, лёгкое доведение прицела и автоогонь), отклик на каждое событие боя (L.juice, звук,
 * надписи), меню Golem.flow, музыка по накалу, Golem.test.state, точки проверки и встроенный Golem.test.autoplay.
 *
 * Взрослый бой (style: 'real' или humans: true; Дима 01.12, только реалистичные шутеры): враги-люди с реакцией, слухом,
 * укрытиями и очередями (genre-fps-tactics.js), попадания по костям (genre-fps-zones.js), ноги бегут, корпус целится,
 * смерть по удару (genre-fps-view.js), в голову свой звук и отметка (genre-fps-pro.js). Мульт как был. Сети у шутера нет.
 *
 * Прицел во всех играх (genre-fps-aim.js, Дима 02.12): правая кнопка мыши держать, на телефоне кнопка «прицел» у огня
 * (переключатель); обзор уже, мышь и палец медленнее, разброс меньше, мушка ствола в центр кадра (у оружия из деталей
 * без мушки — точка по центру).
 *
 * Гранаты (genre-fps-nade.js, вид genre-fps-nade-look.js, Дима 04.12): G или кнопка на телефоне, запас T.hero.grenades
 * (по умолчанию у военных и тактических тем), подбор на уровне; бот бросает их сам.
 *
 * Свой код агента (js/extra.js: extra(fps({ theme }))): game.ready, on, every, state, add, act, hud.line, ядро в
 * genre-topdown-hooks.js, события и действия в genre-fps-extend.js. Бот играет сам и с ним.
 *
 * Приёмы управления, оружия и врагов по образцу Kenney Starter Kit FPS (MIT, (c) 2025 Kenney, полный текст в
 * конце файла): скорость тянется к желаемой, тяжесть и прыжок, отдача взгляда и оружия, смена оружия опусканием,
 * разброс и дробь лучами, просадка камеры при посадке. Модели Kenney не берём: враги из бестиария и деталей look3d,
 * стволы от первого лица — модели библиотеки golem-models@1/guns (look3d-guns.js, CC0 Quaternius).
 */
import { look3d } from './look3d.js'
import './mech.js'
import './blocks.js'
import { normalizeTheme, goalLine } from './genre-fps-theme.js'
import { skyLook, makeWeather } from './genre-behind-sky.js'
import { createSim } from './genre-fps-sim.js'
import { buildStage } from './genre-fps-stage.js'
import { makeView } from './genre-fps-view.js'
import { makeHud, goalText, portraitPad, isPortrait } from './genre-fps-hud.js'
import { makeTeamLook } from './genre-fps-team-look.js'
import { makeTacLook } from './genre-fps-tac-look.js'
import { tacBoot, tacSig, TAC_PICK } from './genre-fps-tac-lobby.js'
import { tacMenu } from './genre-fps-tac-menu.js'
import { makeArmory } from './genre-fps-tac-armory.js'
import { tacSkin } from './genre-fps-tac-skin.js'
import { makeGold, tacGoldOf, tacHeroKills } from './genre-fps-tac-gold.js'
import { makeBot, keysOf } from './genre-fps-bot.js'
import { wireExtend } from './genre-topdown-hooks.js'
import { fpsExtend } from './genre-fps-extend.js'
import { beastModels, beastMode } from './genre-bestiary.js'
import { castMode, foeCode } from './genre-humans.js'
import { bestiaryOf } from './look3d-bestiary.js'
import { realLook } from './look3d-real.js'
import { proOf } from './genre-fps-tactics.js'
import { proFeel } from './genre-fps-pro.js'
import { AIM, aimSens, zoomOf, aimHud } from './genre-fps-aim.js'
import { fpsSolid } from './genre-fps-solid.js'
import { fpsBreak } from './genre-fps-break.js'
import { nadeLook } from './genre-fps-nade-look.js'

// Поворот за пиксель мыши (и за пиксель бота): 0,0025 рад, как у стенда L.juice.
export const SENS = 0.0025
// Optional ?sens=1.5 in the address: the mouse and finger look faster (above 1) or slower (below 1); 1 by default, 0.3 to 3
const sensMul = (() => { const m = typeof location !== 'undefined' && location ? /[?#&]sens=([0-9.]+)/.exec(String(location.href || '')) : null, v = m ? parseFloat(m[1]) : 1; return Number.isFinite(v) ? Math.max(0.3, Math.min(3, v)) : 1 })()
const GUN_SOUND = { pistol: 'pistol', rifle: 'rifle', shotgun: 'shotgun', sniper: 'sniper', plasma: 'plasma', bow: 'bow', crossbow: 'crossbow', magic: 'laser' }
const SHOT_SOUND = { bullet: 'pistol', arrow: 'bow', orb: 'laser', spit: 'splash', fire: 'laser' }
const WALL_MAT = { future: 'metal', old: 'stone', now: 'stone', deep: 'stone' }
const STEP = { future: 'step_metal', old: 'step_stone', now: 'step_stone', deep: 'step_water' }

export function fps(opts = {}) {
  const G = globalThis.Golem
  if (!G || !G.loop) throw new Error('fps: include /lib/golem-kit@1/golem-kit.js first')
  // Tactical lobby (genre-fps-tac-lobby.js): another map or mode chosen there comes back after the reload.
  const rawIn = opts && opts.theme !== undefined ? opts.theme : opts
  const { theme: T, warnings } = normalizeTheme(tacBoot(rawIn, G.store ? G.store.get(TAC_PICK, null) : null, globalThis.location ? location.hash : ''))
  if (T.tac) T.tac.sig = tacSig(rawIn)
  // Gold of the tactical match (tactical.gold, genre-fps-tac-gold.js): kept on the device, buys gun paints in the lobby.
  const GOLD = T.tac && T.tac.gold ? makeGold(G.store) : null
  if (GOLD) T.tac.paint = GOLD.paint
  if (warnings.length) console.warn('[fps] theme: ' + warnings.join('; '))
  const rawMenu = ((opts && opts.theme !== undefined ? opts.theme : opts) || {}).menu // главное меню (golem-title.js), проверяет набор
  document.documentElement.lang = T.lang
  if (T.tac) tacSkin(document)
  document.title = T.title
  // Время суток и погода: палитра сеттинга на время сборки вида, свет и туман в look3d.
  const sky = skyLook(G, T)
  let L
  try { L = look3d({ style: T.style, setting: T.setting, seed: T.seed, folio: true, reveal: ((r) => !!r && (r.reveal === true || (!!r.look && r.look.reveal === true)))(opts && opts.theme !== undefined ? opts.theme : opts) /* Дима 01.12: в шутере мир не проявляется кругом, только по reveal: true */, fov: 74, hills: false, grass: false, light: sky.light, time: T.time }) } finally { sky.restore() }
  // Реализм (style: 'real', look3d-real.js): ставится до сцены, чтобы стены, пол и лампы уровня взяли его поверхности.
  const RL = T.style === 'real' ? realLook(L, { time: T.time }) : null
  const THREE = L.THREE, J = L.juice, SND = G.sound, P = L.palette, X = T.texts
  const sim = createSim(T, G.mech, { touch: G.isTouch, seed: 1 })
  const stage = buildStage(L, T, sim)
  const view = makeView(L, T, sim, stage)
  // Настоящая геометрия уровня (genre-fps-solid.js): лестницы и пандусы к ящикам, капсула героя, обломки от стен.
  fpsSolid(L, T, sim, stage)
  // Взрослый бой: свой отклик попаданий в голову (genre-fps-pro.js).
  const PRO = proOf(T) ? proFeel(L, T, G.sound) : null
  // Модели бестиария темы грузятся до старта боя: экран загрузки набора ждёт их (Golem.loading).
  // Враги, которых рисует код (зомби и звери, genre-humans.js foeCode), модель не грузят: она не покажется.
  const drawn = castMode(T, 'fps'), byModel = [...Object.values(T.enemies), T.boss].filter((d) => d && !foeCode(d, drawn))
  const beasts = bestiaryOf(L).preload(beastModels(byModel, beastMode()))
  const hud = makeHud(T, L, sim)
  // Командный бой (союзники, tdm, domination, capture; genre-fps-team-look.js): без них TL null, всё как было.
  // Раунды с зарядом (tactical, mode 'bomb'; genre-fps-tac-look.js): свой экран раунда и магазин вместо командного.
  const TL = makeTacLook(L, T, sim, hud, { G, SND, view, at3: (x, y, z, vol) => at3(x, y, z, vol) }) || makeTeamLook(L, T, sim, hud, { G, SND, view, goalLine })
  // tdm and hold on the tactical map: the free weapon pick after every respawn (genre-fps-tac-armory.js).
  const ARM = makeArmory(T, L, sim, { G, SND, canvas: L.renderer.domElement })
  const weather = T.level.roof ? { update() {} } : makeWeather(L, T)
  if (SND.preload && Object.keys(T.sounds).length) SND.preload(Object.values(T.sounds))
  // Записанные звуки набора (audio.js, golem-sfx@1): стволы, взрывы, попадания, шаги качаются, пока идёт меню.
  if (SND.bank) SND.bank.load('guns boom hits steps')
  // Свой код: подписки, снимок, действия, добавленное в сцену, строки экрана.
  const ext = wireExtend('fps', sim, fpsExtend(T, sim, {
    say: (t) => hud.banner(t, '', false, 2.2),
    text: (p, t, kind) => L.fx.text(p, t, { color: kind === 'heal' ? '#69ff7e' : P.gold, size: 22 }),
  }), { L, lines: hud })

  // ---------- ввод ----------
  // Присед на C, не на Ctrl: Ctrl+W в браузере закрывает вкладку.
  G.input.bind({ fire: ['Mouse0', 'KeyF', 'KeyJ'], aim: ['Mouse2'], jump: ['Space'], run: ['ShiftLeft', 'ShiftRight'], crouch: ['KeyC'], reload: ['KeyR'], next: ['KeyQ'], nade: ['KeyG'], s1: 'Digit1', s2: 'Digit2', s3: 'Digit3', s4: 'Digit4' })
  // Раунды с зарядом: E держит действие (установка, обезвреживание), B открывает магазин.
  if (TL && TL.input) G.input.bind({ use: ['KeyE'], buy: ['KeyB'], radio: ['KeyZ'] })
  if (ARM) G.input.bind({ buy: ['KeyB'] })
  G.input.lockPointer(L.renderer.domElement)
  // Прицел на телефоне — переключатель у огня (слева выше него): большой палец ведёт взгляд и жмёт огонь, держать им
  // ещё и прицел нельзя (как в Last Beacon). Смена оружия, если она есть, над огнём.
  const buttons = [{ action: 'fire', icon: 'fire', look: true, size: 86 }, { action: 'jump', icon: 'jump' }, { action: 'reload', icon: 'reload' }]
  buttons.push({ action: 'aim', icon: 'aim', mode: 'toggle', label: AIM.label[T.lang] || AIM.label.en })
  buttons.push({ action: 'crouch', icon: 'down', mode: 'toggle' })
  // Гранаты (genre-fps-nade.js): кнопка с числом запаса, только если они есть в теме.
  const NADES = T.hero.grenades > 0 || !!(T.tac && T.tac.mode === 'bomb')
  if (NADES) buttons.push({ action: 'nade', icon: 'grenade' })
  if (T.weapons.length > 1) buttons.push({ action: 'next', icon: 'swap' })
  // Портрет телефона: кнопки двумя рядами между стиком и огнём (portraitPad); телефон повернули или сменили размер
  // кнопок в меню: набор кнопок собирается заново. Горизонтальный экран и компьютер: прежняя дуга набора.
  const padKey = () => (isPortrait(G.view.w, G.view.h, G.isTouch) ? G.view.w + '|' + Math.min(1.6, Math.max(0.6, +G.store.get('_tscale', 0) || 1)) : '')
  const padOf = (key) => G.touch({ joystick: 'left', look: true, autofire: true, buttons: key ? portraitPad(buttons, +key.split('|')[0], +key.split('|')[1]) : buttons })
  let padWas = padKey(), pad = padOf(padWas)
  let wheel = 0, wheelAt = 0
  addEventListener('wheel', (e) => { const t = performance.now(); if (t - wheelAt < 150 || !e.deltaY) return; wheelAt = t; wheel = e.deltaY > 0 ? 1 : -1 }, { passive: true })
  const inp = {}
  // Прицел: мышь и палец медленнее во столько же раз, во сколько увеличена картинка (бот делит на то же число).
  const sensNow = () => sensMul * aimSens(zoomOf(gunOf(sim.guns.cur), view.sight.kind), sim.S.hero.ads || 0)
  const unAim = () => { if (pad && pad.set) pad.set('aim', { on: false }) }
  const aimUi = aimHud()
  // Телефон: прицел чуть тянется к врагу рядом с перекрестием (палец неточен), автоогонь, когда враг под прицелом.
  function assist() {
    const S = sim.S, H = S.hero, ey = sim.eye()
    let best = null, bd = 0.14
    for (const e of S.enemies) {
      const dx = e.x - H.x, dz = e.z - H.z, d = Math.hypot(dx, dz)
      if (d > 40 || !e.vis) continue
      const b = sim.body(e), ty = b.mid || (e.y + b.top) * 0.55
      let ey2 = Math.atan2(-dx, -dz) - H.yaw
      while (ey2 > Math.PI) ey2 -= Math.PI * 2
      while (ey2 < -Math.PI) ey2 += Math.PI * 2
      const ep = Math.atan2(ty - ey, d) - H.pitch, err = Math.hypot(ey2, ep)
      if (err < bd) { bd = err; best = [ey2, ep] }
    }
    if (best) { inp.dyaw += best[0] * 0.08; inp.dpitch += best[1] * 0.08 }
  }
  function readInput() {
    const I = G.input, a = I.axis(), lk = I.look
    inp.ax = a.x; inp.ay = a.y
    const k = SENS * sensNow()
    inp.dyaw = -(lk.dx || 0) * k; inp.dpitch = -(lk.dy || 0) * k
    inp.aim = I.down('aim')
    if (G.isTouch) assist()
    inp.nade = NADES && I.pressed('nade')
    inp.jump = I.pressed('jump'); inp.run = I.down('run'); inp.crouch = I.down('crouch'); inp.reload = I.pressed('reload')
    inp.next = I.pressed('next') ? 1 : wheel; wheel = 0
    inp.slot = I.pressed('s1') ? 0 : I.pressed('s2') ? 1 : I.pressed('s3') ? 2 : I.pressed('s4') ? 3 : undefined
    if (T.tac) { inp.knife = I.pressed('s3'); inp.slot = I.pressed('s1') ? 0 : I.pressed('s2') ? 1 : undefined }
    if (inp.slot !== undefined && inp.slot >= T.weapons.length) inp.slot = undefined
    inp.fire = I.down('fire') || (G.isTouch && !!pad && pad.autofire && sim.underAim() > 0)
    if (TL && TL.input) TL.input(I, inp)
    if (ARM) ARM.input(I, inp)
  }

  // ---------- отклик: каждое событие боя видно, слышно и ощутимо ----------
  const own = (k) => (T.sounds[k] ? { sound: false } : {})
  const file = (k, o) => { if (!T.sounds[k] || !SND.playFile) return false; SND.playFile(T.sounds[k], { event: k, ...o }); return true }
  const sound = (k, name, o) => { if (!file(k, o)) SND.play(name, o) }
  const cam = L.camera, v3 = new THREE.Vector3()
  // Звук из точки: громкость по расстоянию, панорама по кадру; dist (метры) даёт сведению срез верхов вдали
  // и предел дальности (audio-voices.js).
  const at3 = (x, y, z, vol = 1) => {
    v3.set(x, y, z).project(cam)
    const d = Math.hypot(x - cam.position.x, z - cam.position.z)
    return { vol: vol * Math.max(0.12, Math.min(1, 6 / (2 + d * 0.5))), pan: v3.z < 1 ? Math.max(-0.8, Math.min(0.8, v3.x * 0.7)) : 0, dist: d }
  }
  const matOf = (e) => { const k = sim.defOf(e); if (k.model) return 'flesh'; const kind = k.look && (k.look.kind || (k.look.shape === 'blob' ? 'blob' : '')); return kind === 'robot' || kind === 'armored' ? 'metal' : kind === 'blob' ? 'energy' : 'flesh' }
  const bloodOf = (e) => { const k = sim.defOf(e); return k.blood || (matOf(e) === 'metal' ? '#ffb347' : matOf(e) === 'energy' ? (k.look.color || P.accent) : '#b3202a') }
  const gunOf = (id) => T.weapons.find((g) => g.id === id)
  // Куски и следы по форме (genre-fps-break.js): бочки и предметы у стен бьются, дыры, кровь и гарь на стенах.
  const BRK = fpsBreak(L, T, sim, stage, { matOf, bloodOf })
  // Гранаты: в полёте, запас на экране, знак «граната рядом», след взрыва по форме пола (genre-fps-nade-look.js).
  const NL = nadeLook(L, T, sim, { at3, decals: BRK.holes })
  let ended = false, best = G.store.get('best', 0), clock = 0, alertT = 0, headT = 0
  // Шаг по пути (genre-fps-feel.js): пол эпохи (под открытым небом трава или песок), сила по скорости 0.3..1.
  view.feel.onStep = (k) => { if (!sim.S.lost) SND.play(T.level.roof ? STEP[T.era] : T.setting === 'desert' ? 'step_sand' : T.setting === 'nature' || T.setting === 'fantasy' ? 'step_grass' : STEP[T.era], { vol: 0.3 * Math.min(1.1, 0.35 + 0.8 * k) }) }
  // Сильная посадка: короткая вибрация телефона (набор сам глушит её там, где её нет).
  view.feel.onBuzz = (Lk) => { try { if (G.isTouch && navigator.vibrate) navigator.vibrate(Math.round(40 + 40 * Math.min(1, Lk - 0.8))) } catch (_) {} }
  const results = []
  let endTimer = 0
  const later = (fn, ms) => { clearTimeout(endTimer); endTimer = setTimeout(fn, ms) }
  const cancelEnd = () => { clearTimeout(endTimer); endTimer = 0 }
  function feel(e) {
    if (TL && TL.feel(e)) return
    switch (e.type) {
      case 'knife': view.knifeSwing(); file('jump', { vol: 0.5 }); break
      case 'shot': {
        const g = gunOf(e.gun)
        // Выстрел звучит своим стволом (записи набора, Дима 04.12: «как микроволновка»): у снайперки и плазмы свой
        // звук, не винтовки и лазера вида; свой звук темы (sounds.shot) главнее.
        J.shot(e.view, { to: e.to, sound: false })
        if (!T.sounds.shot) SND.play((g && GUN_SOUND[g.type]) || e.view, { auto: !!g && g.rate >= 5 })
        view.shot()
        // Реализм: вспышка выстрела светит на стены и врагов (пул ламп look3d-real.js).
        if (RL) RL.flash(cam.localToWorld(v3.set(0.15, -0.1, -0.7)), g && g.type === 'plasma' ? P.accent : '#ffb35a', g && g.type === 'shotgun' ? 26 : 16, 0.07, 10)
        // Свой звук темы: тип оружия выбирает запись таблицы sounds.shot, auto (от 5 выстрелов в секунду)
        // играет выстрелы «очереди» из файла по кругу, одиночное оружие берёт из неё один выстрел.
        file('shot', { vol: 0.7, weapon: g ? g.type : '', auto: !!g && g.rate >= 5 })
        if (g && (g.type === 'sniper' || g.type === 'crossbow')) L.fx.shake(0.06, 0.1)
        break
      }
      case 'impact': {
        const mat = e.kind === 'crate' ? (T.era === 'future' || T.era === 'deep' ? 'metal' : 'wood') : WALL_MAT[T.era] || 'stone'
        J.impact(e.at, mat, { normal: e.n ? new THREE.Vector3(...e.n) : null, sound: e.kind !== 'floor', decal: !RL && !BRK.holes })
        // Реализм: след пули остаётся (декаль с текстурой), по металлу искры светом.
        if (RL) { RL.hole(e.at, e.n || [0, 1, 0]); if (mat === 'metal') RL.flash(e.at, '#ffb060', 5, 0.06, 4) }
        break
      }
      case 'hit': {
        const o = view.actorOf(e.e)
        if (!o) break
        if (RL && Math.random() < 0.35 && matOf(e.e) === 'flesh') RL.blood([e.e.x + (Math.random() - 0.5) * 0.8, e.e.y, e.e.z + (Math.random() - 0.5) * 0.8], 0.3 + Math.random() * 0.3, bloodOf(e.e))
        if (clock - o.userData.hitAt > 0.1) { o.userData.hitAt = clock; J.impact(e.at, matOf(e.e), { target: o, color: bloodOf(e.e), knock: 0, damage: Math.round(e.dmg), crit: e.head, ...(T.tac && (e.by || e.unit) ? { mark: false } : {}), ...own('hit') }); if (o.play && !o.userData.model) o.play('hit') }
        else J.damage(o, Math.round(e.dmg), { crit: e.head })
        if (PRO) view.flinch(e)
        file('hit', { vol: 0.6 })
        break
      }
      case 'headshot': if (PRO) PRO.headshot(e, clock, bloodOf(e.e)); if (clock - headT > 0.4) { headT = clock; hud.toast(X.headshot, 0.8); if (!PRO) sound('headshot', 'hit_metal', { vol: 0.5, pitch: 1.4 }) } break
      case 'kill': {
        const o = view.killed(e.e, e), col = bloodOf(e.e)
        if (o && !e.quiet) J.kill(o, { remove: false, color: col, from: cam.position, ...(T.tac && (e.by || e.unit || e.e.team === 0) ? { mark: false } : {}), ...own('kill') })
        else if (o) L.fx.burst([e.e.x, 1, e.e.z], { colors: [col, '#ffffff'], count: 10, speed: 3, life: 0.5, shape: 'spark' })
        if (RL && matOf(e.e) === 'flesh') RL.blood([e.e.x, e.e.y, e.e.z], (1.2 + Math.random()) * e.e.size, col)
        else J.stain([e.e.x, 0.02, e.e.z], 'paint', { color: G.looks.mix ? G.looks.mix(col, '#000000', 0.3) : col, size: 0.8 * e.e.size })
        if (!e.quiet) file('kill', { vol: 0.7 })
        break
      }
      case 'hurt': J.hurt(Math.min(2, e.dmg / 12), own('hurt')); file('hurt'); hud.hurt(e.x, e.z); break
      // Взрыв магии и плазмы в точке попадания легче: кольцо и искры; бочка, подрывник и метки босса: настоящий взрыв.
      case 'explode':
        if (e.src === 'gun') { L.fx.ring([e.x, Math.max(0.1, e.y), e.z], { color: P.accent, size: e.r * 1.6, life: 0.3 }); L.fx.burst([e.x, e.y, e.z], { colors: [P.accent, '#ffffff'], count: 12, speed: 4, life: 0.35, size: 0.2, shape: 'spark' }); SND.play('magic', at3(e.x, e.y, e.z, 0.5)) }
        else { J.explosion([e.x, e.y, e.z], Math.max(0.7, e.r / 2.4), own('explode')); file('explode'); if (RL) RL.flash([e.x, e.y + 0.8, e.z], '#ff9a40', 60, 0.35, 16) }
        break
      case 'pickup': {
        const p = e.p, g = p.kind === 'gun' ? gunOf(p.gun) : null
        const text = p.kind === 'heal' ? X.heal : p.kind === 'ammo' ? X.ammoPick : p.kind === 'armor' ? X.armorPick : p.kind === 'nade' ? X.nadePick : g ? g.name : ''
        J.pickup([p.x, 0.9, p.z], { text: p.kind === 'gun' ? '' : '+' + text, color: p.kind === 'heal' ? P.danger : p.kind === 'armor' ? P.accent : P.gold, name: p.kind === 'heal' ? 'heal' : 'powerup', ...own('pickup') })
        file('pickup')
        if (p.kind === 'gun') hud.banner(X.newGun, text, false, 1.8); else hud.toast(text)
        break
      }
      case 'key': J.pickup([e.x, 1.1, e.z], { text: T.objective.name, color: P.gold, name: 'powerup' }); hud.banner(X.got.replace('{name}', T.objective.name), X.toExit, false, 2.4); SND.play('fanfare'); break
      case 'door': { const s = at3(e.x, 1.5, e.z, 0.7); sound('door', 'open', s); if (e.locked) hud.banner(X.opened, X.toExit, false, 2); break }
      case 'locked': hud.banner(X.locked.replace('{name}', T.objective.name), '', true, 1.6); SND.play('deny'); break
      case 'alert': if (clock - alertT > 10 && !e.e.boss) { alertT = clock; hud.toast(X.alert, 1.2) } break
      case 'telegraph': {
        const o = e.mark ? null : view.actorOf(e.e)
        if (o) L.fx.flash(o, e.kind === 'swing' ? '#ffffff' : P.danger, 0.16)
        if (e.kind === 'slam' || e.kind === 'rain' || e.kind === 'charge') view.mark(e.e, e.kind, e.r || 2, e.time)
        if (e.kind === 'fuse') SND.play('click', at3(e.e.x, 1, e.e.z, 0.9))
        else if (e.kind === 'charge') SND.play('boost', at3(e.e.x, 1, e.e.z, 0.7))
        else if (e.kind === 'volley') SND.play('magic', { vol: 0.7 })
        break
      }
      case 'enemyShot': { const s = e.s; if (!file('enemyShot', at3(s.x, s.y, s.z, 0.6))) SND.play(SHOT_SOUND[s.look] || 'laser', at3(s.x, s.y, s.z, 0.45)); L.fx.burst([s.x, s.y, s.z], { colors: ['#ffffff', P.danger], count: 3, speed: 1.5, life: 0.15, size: 0.12, shape: 'spark' }); break }
      case 'blocked': L.fx.burst([e.s.x, e.s.y, e.s.z], { colors: ['#ffffff', P.gold], count: 5, speed: 2.5, life: 0.25, size: 0.14, shape: 'spark' }); break
      case 'boss': hud.banner(T.boss.name, X.boss, true, 3); if (!file('boss')) SND.music.cue('boss'); SND.music.intensity(1, 2); J.zoom(0.05); L.fx.shake(0.25, 0.5); break
      case 'bossPhase': hud.banner(X.phase, T.boss.name, true, 2); J.shockwave([e.e.x, 0.05, e.e.z], { size: 7 }); L.fx.shake(0.35, 0.4); SND.play('boss'); break
      case 'summon': L.fx.ring([e.e.x, 0.1, e.e.z], { color: P.danger, size: 5, life: 0.5 }); SND.play('spawn', { vol: 0.7 }); break
      case 'bossDead': J.slowmo(0.3, 1.2); J.explosion([e.e.x, 1.5, e.e.z], 2.4); L.fx.confetti([e.e.x, 2.5, e.e.z], { sound: false }); hud.banner(X.bossDown, T.boss.name, false, 3); SND.play('fanfare'); break
      case 'stun': L.fx.burst([e.e.x, 1.9 * e.e.size, e.e.z], { colors: [P.gold, '#ffffff'], count: 10, speed: 2, life: 0.8, shape: 'star', gravity: 0 }); SND.play('hit_metal', { vol: 0.6 }); break
      case 'slam': J.shockwave([e.x, 0.05, e.z], { size: e.r * 2 }); J.stain([e.x, 0.02, e.z], 'dent', { size: 2 }); L.fx.shake(0.4, 0.35); SND.play('cannon', at3(e.x, 0.5, e.z)); break
      case 'volley': L.fx.ring([e.e.x, 0.45, e.e.z], { color: P.danger, size: 4, life: 0.4 }); break
      case 'wave': hud.banner(X.wave.replace('{n}', e.n).replace('{m}', e.m), e.boss ? T.boss.name : T.objective.name || '', !!e.boss, 2.4); sound('wave', e.boss ? 'boss' : 'levelup'); break
      case 'cleared': hud.banner(X.cleared, '', false, 2); SND.play('fanfare'); SND.music.intensity(0.35, 2); break
      case 'supply': SND.play('open', { vol: 0.6 }); break
      case 'rush': hud.banner(X.rush, '', true, 2.4); SND.play('boss'); SND.music.intensity(1, 2); break
      case 'objHit': stage.hitObj(); break
      case 'objLost': J.explosion([e.x, 1, e.z], 2); L.fx.shake(0.5, 0.5); hud.banner(X.objLost.replace('{name}', T.objective.name), '', true, 2); break
      case 'swap': { const g = gunOf(e.gun); if (g) { view.arm(g); if (!e.auto) hud.toast(g.name, 1) } SND.play('reload', { vol: 0.45 }); break }
      case 'reload': { const w = J.weapon; if (w && w.reload) w.reload(e.time); file('reload'); break }
      case 'empty': SND.play('empty'); break
      // Прицел: шорох и щелчок на входе, шорох на выходе.
      case 'aim': if (e.on) { SND.play('swing', { vol: 0.16, pitch: 7 }); SND.play('click', { vol: 0.3, pitch: -4 }) } else SND.play('swing', { vol: 0.11, pitch: 3 }); break
      case 'jump': file('jump', { vol: 0.5 }); if (view.jump) view.jump(); break
      case 'slide': SND.play('dash', { vol: 0.4 }); break
      case 'land': view.land(e.v); SND.play('land', { vol: Math.min(0.8, 0.25 + e.v * 0.05) }); break
      case 'won': later(() => finish(true), TL && TL.endDelay ? TL.endDelay : 1600); break
      case 'lost': J.slowmo(0.3, 0.8); later(() => finish(false), TL && TL.endDelay ? TL.endDelay : 1400); break
    }
  }
  function finish(won) {
    if (ended) return
    ended = true
    const S = sim.S, snap = sim.snapshot()
    results.push({ won, t: Math.round(S.t), score: S.score, kills: S.kills, heads: S.heads, hp: Math.round(S.hero.hp), balance: snap.balance })
    if (S.score > best) { best = S.score; G.store.set('best', best) }
    hud.show(false); J.crosshair(false); unAim()
    if (TL) TL.show(false)
    if (ARM) ARM.close(false)
    if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock()
    file(won ? 'win' : 'lose')
    // Итог: враги и время; при поражении ещё строка цели (что не успел).
    const tt = Math.floor(S.t / 60) + ':' + String(Math.floor(S.t % 60)).padStart(2, '0')
    // Командная цель: счёт сторон вместо строки цели, ничья своим заголовком.
    const line = X.kills + ' ' + S.kills + ' · ' + tt + (S.result && TL ? ' · ' + TL.scoreLine() : won ? '' : ' · ' + goalText(T, S, snap.goal))
    // Tactical match: the score of the sides and the time, no points and record of the wave mode; "one more match",
    // the tables of both sides and the gold of the match (kept on the device) on the card.
    const tac = !!(T.tac && TL && TL.endCard)
    // the kills of the hero as the table counts them: the blast of the charge is nobody's kill (S.kills counts it)
    const gold = tac && GOLD ? tacGoldOf(won, tacHeroKills(sim.team.board ? sim.team.board() : null, S.kills), T.tac.mode === 'bomb' && sim.team.snap ? sim.team.snap().us : 0) : 0
    if (gold) GOLD.add(gold)
    const more = tac ? { button: X.tacAgain, content: (card) => TL.endCard(card, gold), subtitle: TL.scoreLine() + ' · ' + tt, score: undefined, best: undefined } : { score: S.score, best }
    if (S.result && S.result.winner === -1) flow.over({ title: X.draw, subtitle: line, sound: false, ...more })
    else if (won) flow.win({ title: X.win, subtitle: line, sound: !T.sounds.win, ...more })
    else flow.over({ title: X.lose, subtitle: line, sound: !T.sounds.lose, ...more })
  }

  // ---------- цикл и меню ----------
  const feelSafe = (e) => { try { feel(e); BRK.feel(e); NL.feel(e); if (ARM) ARM.feel(e) } catch (err) { console.warn('[fps] ' + e.type, err) } }
  let musicT = 0
  function update(dt) {
    if (ended) return
    readInput()
    // Шаг боя, отклик на каждое событие, события и every своего кода.
    ext.step(dt, inp, feelSafe)
    const S = sim.S, H = S.hero
    hud.sync(dt, sim.goal.snap())
    if (TL) TL.sync(dt)
    if (ARM) { ARM.sync(dt); if (sim.team && sim.team.holdShield) sim.team.holdShield(ARM.isOpen) }
    if (padKey() !== padWas) { padWas = padKey(); pad = padOf(padWas) }
    if (pad && pad.set) { pad.set('reload', { cooldown: sim.guns.cooldown }); if (T.weapons.length > 1) pad.set('next', { hidden: sim.guns.list.length < 2 }); if (NADES) pad.set('nade', { count: H.nades, ready: H.nades > 0 }) }
    // Шаги звучат из view.feel.onStep: по пройденному пути, в такт покачиванию (ниже, после создания вида).
    if ((musicT -= dt) <= 0) { musicT = 1.5; const b = S.boss && S.boss.alert; SND.music.intensity(b ? 1 : Math.min(0.9, 0.35 + 0.11 * Math.min(5, S.alerted)), 2) }
  }
  function render(dt) {
    clock += dt
    BRK.update(dt)
    NL.update(dt, clock)
    view.sync(dt, clock)
    aimUi.set(ended || !flow || flow.state !== 'play' ? 0 : sim.S.hero.ads, !view.sighted, view.sight)
    weather.update(dt)
    L.render()
  }
  function begin(name) {
    cancelEnd()
    ended = false
    G.time.reset()
    view.reset()
    NL.reset()
    view.arm(gunOf(sim.guns.cur) || T.weapons[0])
    hud.show(true); J.crosshair(true); unAim()
    if (TL) { TL.reset(); TL.show(true) }
    if (ARM) ARM.reset()
    ext.begin(name || '')
  }
  function start() {
    sim.reset(1 + Math.floor(Math.random() * 1e6))
    begin('')
    SND.music.intensity(0.35, 1)
    hud.banner(goalLine(T), T.subtitle || '', false, 3)
  }
  function focus(name) {
    if (!sim.focus(name)) return
    begin(name)
  }
  const loop = G.loop(update, render)
  // Меню паузы: событие pause своему коду; указатель отпускается в меню.
  let flow = null
  flow = G.flow({
    title: T.title, subtitle: T.subtitle || X.intro, controls: [...(G.isTouch ? (NADES ? [...X.touch, X.nadeTouch] : X.touch) : NADES ? [...X.keys, X.nadeKey] : X.keys), ...(TL && TL.input && !G.isTouch ? ['E: ' + X.tacUse + ' · B: ' + X.tacShop + (T.tac && T.tac.mode === 'bomb' ? ' · Z: ' + X.tacRadio : '')] : [])], lang: T.lang, loop, music: T.tac ? undefined : T.music, orientation: 'landscape', start,
    menu: () => { cancelEnd(); hud.show(false); if (TL) TL.show(false); if (ARM) ARM.close(false); J.crosshair(false); unAim(); ended = true },
    pause: () => { if (flow && flow.state === 'pause') ext.pause(true) },
    resume: () => ext.pause(false),
    // Главное меню: взгляд медленно ходит по сцене (вид от первого лица, без облёта сквозь стены).
    // Tactical match: the lobby with sides, mode, map, difficulty and the weapon catalog (genre-fps-tac-menu.js).
    mainMenu: G.title ? G.title.of(rawMenu, T.tac ? tacMenu(G, L, T, { gold: GOLD }) : { scene: G.title.orbit(L, { mode: 'look' }) }) : undefined,
  })

  // ---------- проверка ботом: те же клавиши и тот же поворот взгляда, что у игрока ----------
  G.test.state(() => Object.assign(sim.snapshot(), { warnings: warnings.slice(0, 4) }))
  for (const n of sim.focusNames) G.test.focus(n, () => focus(n))
  G.test.autoplay(async (bot) => {
    const ai = makeBot(bot.skill == null ? 1 : bot.skill, { nades: NADES }), held = {}, t0 = performance.now()
    const set = (a, on) => { if (!!held[a] !== !!on) { held[a] = !!on; bot.hold(a, !!on) } }
    for (let s = bot.state(); s && !s.won && !s.lost; s = bot.state()) {
      const d = ai.decide(s, (performance.now() - t0) / 1000), k = keysOf(d)
      for (const a of ['left', 'right', 'up', 'down']) set(a, k[a])
      set('fire', d.fire); set('run', d.run); set('aim', d.aim)
      // Раунды с зарядом: действие той же клавишей, что у игрока; закупка: открыть магазин, быстрая закупка, закрыть.
      if (TL && TL.input) { set('use', d.use); if (d.buy) { bot.press('buy', 40); await bot.wait(160); bot.press('jump', 40); await bot.wait(160); bot.press('buy', 40); await bot.wait(120) } }
      // В прицеле поворот медленнее: бот двигает мышь на столько больше, чтобы повернуть ровно на d.dyaw.
      if (d.dyaw || d.dpitch) { const k = SENS * sensNow(); bot.look(-d.dyaw / k, -d.dpitch / k) }
      if (d.jump) bot.press('jump', 40)
      if (d.reload) bot.press('reload', 40)
      if (d.nade) bot.press('nade', 40)
      await bot.wait(50)
    }
    for (const a of Object.keys(held)) set(a, false)
    const end = bot.state()
    return end && end.won ? 'win' : 'lose'
  })

  // Прогрев шейдеров под меню: первый выстрел без заминки.
  view.arm(T.weapons[0])
  try { L.renderer.compile(L.scene, L.camera) } catch (_) {}
  view.sync(0, 0)
  const api = { theme: T, warnings, L, sim, view, stage, hud, flow, loop, results, focus, SENS, beasts, guns: view.gunsReady, real: RL, brk: BRK, nades: NL }
  ext.attach(api)
  globalThis.__fps = api
  return api
}

export default fps

/*
 * Приёмы управления героем (скорость, тяжесть, прыжок, просадка камеры при посадке), оружия (отдача взгляда и
 * оружия, разброс и несколько лучей у дробовика, смена оружия опусканием) и врагов перенесены из Kenney Starter
 * Kit FPS (https://github.com/KenneyNL/Starter-Kit-FPS), лицензия MIT:
 *
 * MIT License
 *
 * Copyright (c) 2025 Kenney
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
