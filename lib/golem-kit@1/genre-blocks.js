/*
 * genre-blocks.js: движок жанра «мир из блоков» для бесплатных игр Golem: песочница и выживание с блоками
 * (Дима 28.11.2026: люди просят такие игры, а агент за свой бюджет пишет их с нуля слабо; бесплатная игра
 * стартует с готовой основы жанра, агент пишет тему, а не игру).
 *
 *   <script src="/lib/golem-kit@1/golem-kit.js"></script> + importmap three
 *   import { blocks } from '/lib/golem-kit@1/genre-blocks.js'
 *   blocks({ theme: { title, lang, style, setting, mode, camera, world, time, goals, hero, start, blocks, items, recipes, mobs, animals, texts, music, sounds, balance, drops, stations, worldMenu, modes } })
 *
 * Тема проверяется genre-blocks-theme.js, таблицы блоков и биомов genre-blocks-data.js, мир по зерну
 * genre-blocks-gen.js и genre-blocks-world.js, сетка кусков genre-blocks-mesh.js, текстуры кодом
 * genre-blocks-atlas.js, игра genre-blocks-sim.js (жители genre-blocks-mobs.js, цели genre-blocks-goal.js,
 * выпавшие предметы genre-blocks-drops.js, живой мир genre-blocks-phys.js: сыпучие блоки, бочонок пороха, падение
 * деревьев, шаги воды при world.physics; станки genre-blocks-stations.js: верстак и печь при stations; сохранение
 * genre-blocks-save.js), меню мира genre-blocks-menu.js (плитки «Режим» и «Мир», окно зерна), вид genre-blocks-view.js (трещины,
 * осколки, выпавшие предметы, падающие блоки и обломки взрыва genre-blocks-fx.js, рука genre-blocks-hand.js), экран genre-blocks-hud.js, бот genre-blocks-bot.js
 * (подсказки ему genre-blocks-nav.js). Здесь: ввод (мышь с захватом указателя, клавиши, телефон: левый стик,
 * правая половина экрана для обзора, кнопки «ломать», «ставить», «прыжок», «рюкзак»), отклик на каждое событие
 * (звук, частицы, надписи), меню Golem.flow, сохранение мира в Golem.store, Golem.test.state, точки проверки и
 * встроенный Golem.test.autoplay.
 *
 * Мир и меню: «Начать игру» продолжает сохранённый мир; «Начать заново» в паузе строит
 * новый мир (зерно темы со сдвигом); после гибели «Играть снова» возвращает героя на место старта в том же мире;
 * после победы «Играть снова» оставляет мир для свободной игры. Тема с worldMenu или двумя modes: в главном меню
 * плитки «Мир» (продолжить или новый мир с зерном) и «Режим»; смена режима перезагружает страницу и сразу
 * начинает игру, у каждого режима свой мир (ключ bw у режима темы, bw_<режим> у другого).
 *
 * Свой код агента (js/extra.js: extra(blocks({ theme }))): game.ready, on, every, zone, state, add, act, hud.line,
 * ядро в genre-topdown-hooks.js, события и действия в genre-blocks-extend.js. Бот играет сам и с ним.
 */
import { look3d } from './look3d.js'
import { normalizeTheme, goalText } from './genre-blocks-theme.js'
import { createSim } from './genre-blocks-sim.js'
import { makeAtlas } from './genre-blocks-atlas.js'
import { makeView } from './genre-blocks-view.js'
import { makeBlast } from './genre-blocks-blast.js'
import { makeHud } from './genre-blocks-hud.js'
import { makeBot } from './genre-blocks-bot.js'
import { themeSig, SAVE_V } from './genre-blocks-save.js'
import { wireExtend } from './genre-topdown-hooks.js'
import { blocksExtend } from './genre-blocks-extend.js'
import { worldMenu, modeOf, saveKey } from './genre-blocks-menu.js'
import { BIOMES, HOT } from './genre-blocks-data.js'
import { realStage } from './look3d-real-stage.js'

// Поворот за пиксель мыши (и за пиксель бота).
export const SENS = 0.0025
const SVG = (d) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>'
const ICONS = {
  dig: SVG('<path d="M4 20 14 10"/><path d="M9 4c5-1 10 2 11 9-3-4-6-5-9-5"/>'),
  use: SVG('<path d="M12 3 21 8v8l-9 5-9-5V8z"/><path d="M3 8l9 5 9-5M12 13v8"/>'),
  inv: SVG('<rect x="4" y="7" width="16" height="13" rx="2"/><path d="M9 7V5a3 3 0 0 1 6 0v2M4 12h16"/>'),
  fly: SVG('<path d="M12 20V5M6 11l6-6 6 6"/><path d="M5 20h14"/>'),
}
// Звук материала: тик копания и его тон, слом и его тон, добавка к слому и её громкость. Тон в полутонах (как ждёт
// Golem.sound.play): -6 это частота 0,7, +4,5 это 1,3. Стекло и лёд звенят (рецепт звона из look3d-shatter.js).
const MAT_SOUND = {
  rock: ['hit_stone', 0, 'hit_stone', -6, 'debris', 0.35],
  metal: ['hit_metal', 0, 'hit_metal', -6, '', 0],
  wood: ['hit_wood', 0, 'hit_wood', -5, 'crash', 0.2],
  soil: ['step_sand', -4, 'step_grass', 0, 'debris', 0.2],
  leaf: ['step_grass', 4.5, 'step_grass', 1.6, '', 0],
  soft: ['tap', 0, 'pop', -4, '', 0],
  glass: ['tap', 6, '', 0, '', 0],
}
const STEP = { grass: 'step_grass', stone: 'step_stone', wood: 'step_wood', sand: 'step_sand', metal: 'step_metal', water: 'step_water' }

export function blocks(opts = {}) {
  const G = globalThis.Golem
  if (!G || !G.loop) throw new Error('blocks: include /lib/golem-kit@1/golem-kit.js first')
  const rawTheme = opts && opts.theme !== undefined ? opts.theme : opts
  const base = normalizeTheme(rawTheme), warnings = base.warnings
  if (warnings.length) console.warn('[blocks] theme: ' + warnings.join('; '))
  // Режим, который игрок выбрал в меню мира (тема с двумя modes): тема читается заново в этом режиме.
  const baseMode = base.theme.mode, mode = modeOf(G, base.theme.modes, baseMode)
  const T = mode === baseMode ? base.theme : normalizeTheme({ ...rawTheme, mode }).theme
  const rawMenu = (rawTheme || {}).menu // главное меню (golem-title.js), проверяет набор
  document.documentElement.lang = T.lang
  document.title = T.title
  const X = T.texts, N = T.reg.names, creative = T.mode === 'creative', biome = BIOMES[T.world.biomes[0]]
  const L = look3d({ style: T.style, setting: T.setting, seed: T.seed, folio: true, reveal: !((r) => r && (r.reveal === false || (r.look && r.look.reveal === false)))(opts && opts.theme !== undefined ? opts.theme : opts), fov: 74, hills: false, ground: false, backdrop: false, clouds: !biome.roof })
  // Реализм (style: 'real'): до вида; время суток ведёт смена дня и ночи движка, стиль ставит дневной свет как основу.
  const RL = realStage(L, T, { time: 'day', far: 1.4 })
  const J = L.juice, SND = G.sound, P = L.palette

  // ---------- сохранённый мир ----------
  // Мир: зерно и правки (genre-blocks-save.js). Golem.store сам переживает закрытое хранилище в кадре сайта.
  // У каждого режима свой мир: режим темы под ключом bw (как раньше), другой режим под bw_<режим>.
  const KEY = saveKey(T.mode, baseMode)
  function loadSave() {
    try {
      const d = G.store.get(KEY, null)
      if (!d || d.v !== SAVE_V || d.sig !== themeSig(T)) return null
      d.parts = []
      for (let i = 0; i < (d.np | 0); i++) d.parts.push(G.store.get(KEY + i, ''))
      return d
    } catch (_) { return null }
  }
  let savedAt = 0, savedEdits = -1, toldOver = false
  function save() {
    try {
      const d = sim.exportSave(), parts = d.parts
      delete d.parts
      d.np = parts.length
      G.store.set(KEY, d)
      for (let i = 0; i < 3; i++) G.store.set(KEY + i, parts[i])
      savedAt = sim.S.t; savedEdits = sim.world.edits.size
      if (d.over && !toldOver) { toldOver = true; console.warn('[blocks] the world has too many edits to save all of them') }
    } catch (e) { console.warn('[blocks] save', e) }
  }
  function wipe() { try { G.store.set(KEY, undefined); for (let i = 0; i < 3; i++) G.store.set(KEY + i, undefined) } catch (_) {} }

  const saved = loadSave()
  const sim = createSim(T, { touch: G.isTouch, run: saved ? saved.run | 0 : 0, save: saved })
  const atlas = makeAtlas(T.reg.tiles, { style: T.style, seed: T.seed })
  const view = makeView(L, T, sim, atlas)
  // Взрыв из кубиков: огонь, дым и пыль (genre-blocks-blast.js); дым и пыль темнеют ночью и под землёй.
  const blast = makeBlast(L, { light: () => (sim.creative ? 1 : sim.gen.roof ? 0.3 : sim.daylight()) })
  if (SND.preload && Object.keys(T.sounds).length) SND.preload(Object.values(T.sounds).flat())
  let panelOpen = false
  const hud = makeHud(T, L, sim, atlas, view, {
    slot: (i) => { sim.S.hot = i },
    swap: (i) => { sim.swap(i, sim.S.hot) },
    pick: (k) => { sim.pick(k) },
    craft: (r) => { sim.craft(r) },
    close: () => panel(false),
  })
  const ext = wireExtend('blocks', sim, blocksExtend(T, sim, { say: (t) => hud.banner(t, '', false, 2.2) }), { L, lines: hud })

  // ---------- ввод ----------
  // Ломать и ставить: мышь (после захвата указателя) или клавиши J и K. Вниз в полёте на C: Ctrl+W закрыл бы вкладку.
  G.input.bind({ dig: ['Mouse0'], use: ['Mouse2'], digKey: ['KeyJ'], useKey: ['KeyK'], jump: ['Space'], run: ['ShiftLeft', 'ShiftRight'], sink: ['KeyC'], inv: ['KeyE', 'KeyI'], fly: ['KeyF'], s1: 'Digit1', s2: 'Digit2', s3: 'Digit3', s4: 'Digit4', s5: 'Digit5', s6: 'Digit6', s7: 'Digit7', s8: 'Digit8', s9: 'Digit9' })
  const canvas = L.renderer.domElement
  G.input.lockPointer(canvas)
  let lockFail = !canvas.requestPointerLock, botOn = false
  document.addEventListener('pointerlockerror', () => { lockFail = true })
  const buttons = [{ action: 'digKey', icon: ICONS.dig, look: true, size: 84 }, { action: 'useKey', icon: ICONS.use, look: true }, { action: 'jump', icon: 'jump' }, { action: 'inv', icon: ICONS.inv }]
  if (creative) buttons.push({ action: 'fly', icon: ICONS.fly }, { action: 'sink', icon: 'down' })
  const pad = G.touch({ joystick: 'left', look: true, buttons })
  let wheel = 0, wheelAt = 0
  // Esc with the bag or a station window open closes the window, not the game: the pause would open over it.
  addEventListener('keydown', (e) => { if (panelOpen && (e.code || e.key) === 'Escape' && !e.repeat) { e.stopImmediatePropagation(); e.preventDefault(); panel(false) } }, true)
  addEventListener('wheel', (e) => { const t = performance.now(); if (t - wheelAt < 90 || !e.deltaY) return; wheelAt = t; wheel = e.deltaY > 0 ? 1 : -1 }, { passive: true })
  const inp = {}
  // station: окно открыто у станка (bench или furnace): его рецепты первыми.
  function panel(on, station) {
    if (on === panelOpen && !(on && station)) return
    panelOpen = on
    hud.panel(on, station)
    if (on && document.pointerLockElement && document.exitPointerLock) document.exitPointerLock()
    SND.play(on ? 'open' : 'back', { vol: 0.4 })
  }
  function readInput() {
    const I = G.input, a = I.axis(), lk = I.look
    // Окно нового мира или уход в другой режим: мир стоит, клавиши игры не читаются.
    if (wm.open || wm.leaving) return false
    if (I.pressed('inv')) panel(!panelOpen)
    let digit
    for (let i = 0; i < HOT; i++) if (I.pressed('s' + (i + 1))) digit = i
    if (panelOpen) {
      // Окно рюкзака: мир стоит, цифры собирают доступный рецепт с этим номером.
      // The digit follows the number on the row: at a station its recipes go first.
      if (digit !== undefined) sim.craft(hud.order()[digit])
      return false
    }
    // Мышью ломаем только с захваченным указателем: первый щелчок его захватывает, а не бьёт по блоку.
    const mouse = G.isTouch || lockFail || botOn || !!document.pointerLockElement
    inp.ax = a.x; inp.ay = a.y
    inp.dyaw = -(lk.dx || 0) * SENS; inp.dpitch = -(lk.dy || 0) * SENS
    // Касание короче кадра: кнопку уже отпустили, но pressed() помнит нажатие этот кадр, и оно не теряется.
    const on = (k) => I.down(k) || I.pressed(k)
    inp.jump = on('jump'); inp.run = I.down('run'); inp.down = I.down('sink')
    inp.dig = on('digKey') || (mouse && on('dig')); inp.use = on('useKey') || (mouse && on('use'))
    inp.fly = I.pressed('fly')
    inp.next = wheel; wheel = 0
    inp.slot = digit; inp.craft = undefined
    return true
  }

  // ---------- отклик: каждое событие видно и слышно ----------
  const file = (k, o) => { if (!T.sounds[k] || !SND.playFile) return false; SND.playFile(T.sounds[k], { event: k, ...o }); return true }
  const sound = (k, name, o) => { if (!file(k, o)) SND.play(name, o) }
  const colorOf = (k) => view.tileColor(k)
  let ended = false, clock = 0, stepD = 0, musicT = 0, endTimer = 0, hungryAt = -99, craftT = 0, craftSaid = false
  const later = (fn, ms) => { clearTimeout(endTimer); endTimer = setTimeout(fn, ms) }
  const results = []
  const matOf = (e) => MAT_SOUND[e.see === 4 || e.key === 'ice' ? 'glass' : e.mat] || MAT_SOUND.rock
  // Тик копания: звук материала с разбросом тона (0,9..1,15 по частоте), чтобы удары не звучали пулемётом.
  function digSound(e) { const m = matOf(e); sound('hit', m[0], { vol: 0.32, pitch: m[1] - 1.8 + Math.random() * 4.2 }) }
  function breakSound(e) {
    if (file('break', { vol: 0.55 })) return
    const m = matOf(e)
    if (!m[2]) { SND.play('hit_metal', { vol: 0.35, pitch: 14 }); SND.play('casing', { vol: 0.6, delay: 0.05 }); SND.play('casing', { vol: 0.45, delay: 0.16, pitch: 5 }); return }
    SND.play(m[2], { vol: 0.55, pitch: m[3] })
    if (m[4]) SND.play(m[4], { vol: m[5] })
  }
  // Живой мир: звук события тише с расстоянием; частые события (осыпь, листва, ствол, вода) не чаще заданного шага.
  const hear = (e) => { const H = sim.S.hero; return Math.max(0.12, Math.min(1, 9 / (3 + Math.hypot(e.x - H.x, e.y - H.y, e.z - H.z)))) }
  const gate = {}
  const rare = (k, sec) => { if (clock - (gate[k] || -9) < sec) return false; gate[k] = clock; return true }
  function softBreak(e) { if (!rare('soft', 0.09)) return; const m = matOf(e); if (m[2]) SND.play(m[2], { vol: (e.why === 'fell' ? 0.42 : 0.16) * hear(e), pitch: m[3] + Math.random() * 3 }) }
  let kegSaid = false, benchSaid = false
  // Подбор: «поп», в серии каждый следующий на полутон выше (до квинты), серия гаснет через 1,5 с.
  let popN = 0, popAt = -9
  function popSound() { if (clock - popAt > 1.5) popN = 0; popAt = clock; sound('pickup', 'pop', { vol: 0.4, pitch: Math.min(7, popN) }); popN++ }
  const mouth = [0, 0, 0]
  function crumbs(key) {
    if (T.camera !== 'first') return
    const H = sim.S.hero
    sim.lookDir(mouth)
    L.fx.burst([H.x + mouth[0] * 0.45, sim.eye() - 0.2 + mouth[1] * 0.45, H.z + mouth[2] * 0.45], { colors: [colorOf(key)], count: 5, speed: 0.9, up: 0.3, life: 0.35, size: 0.05 })
  }
  function feel(e) {
    switch (e.type) {
      case 'dig': digSound(e); view.fx.hit(e); view.swing('dig'); break
      case 'break': if (e.why === 'decay' || e.why === 'fell' || e.why === 'crumble') softBreak(e); else if (e.why !== 'boom') breakSound(e); view.fx.burst(e); if (e.why === 'hero') { view.swing('break'); view.nod() } break
      case 'place': {
        const b = sim.world.blocks[sim.idOf[e.key]]
        sound('place', STEP[b.step] || 'tap', { vol: 0.5, pitch: -2 }); view.fx.place(e); view.swing('place')
        // Первый бочонок: подсказка, как его поджечь.
        if (sim.phys.on && b.boom && !kegSaid) { kegSaid = true; hud.toast(X.kegTip, 5) }
        break
      }
      // Живой мир (world.physics): блок сорвался и упал, ствол рухнул, жидкость заняла клетку, лава встретила воду.
      case 'fall': if (rare('fall', 0.12)) SND.play('step_sand', { vol: 0.3 * hear(e), pitch: -3 + Math.random() * 3 }); break
      case 'thud': view.fx.thud(e); if (rare('thud', 0.07)) { SND.play(e.key === 'gravel' ? 'hit_stone' : 'step_sand', { vol: 0.55 * hear(e), pitch: -8 + Math.random() * 3 }); if (!e.soft) SND.play('land', { vol: 0.3 * hear(e) }) } break
      case 'fell': SND.play('crash', { vol: 0.55 * hear(e) }); SND.play('hit_wood', { vol: 0.5 * hear(e), pitch: -8 }); break
      case 'flow': view.fx.flow(e); if (rare('flow', 0.3)) SND.play(e.key === 'lava' ? 'step_sand' : 'step_water', { vol: 0.34 * hear(e), pitch: -2 + Math.random() * 4 }); break
      case 'quench': view.fx.steam(e); if (rare('steam', 0.2)) SND.play('splash', { vol: 0.4 * hear(e), pitch: 8 }); break
      case 'tick': view.fx.tick(e); SND.play('tap', { vol: 0.55 * hear(e), pitch: e.left < 0.8 ? 10 : 4 }); break
      case 'pickup': popSound(); hud.bump(e.key, e.n); break
      case 'craft': {
        sound('craft', 'buy', { vol: 0.5 }); hud.bump(e.key, e.n)
        // Первый станок: подсказка, что его надо поставить и нажать на него.
        const b = sim.world.blocks[sim.idOf[e.key]]
        if (sim.stations.on && b && b.station && !benchSaid) { benchSaid = true; hud.toast(X.benchTip, 5) }
        break
      }
      // Станки (тема stations): щелчок по станку открывает его окно; печь взяла сырьё; итог вылетел из печи.
      case 'station': panel(true, e.kind); break
      case 'job': SND.play('click', { vol: 0.6 }); SND.play('step_sand', { vol: 0.35, pitch: -7 }); L.fx.burst([e.x + 0.5, e.y + 1.05, e.z + 0.5], { colors: ['#ffe08a', '#ff8a2a'], count: 6, speed: 1.2, up: 1.6, life: 0.4, size: 0.06 }); break
      case 'jobDone': SND.play('pop', { vol: 0.5 * hear(e), pitch: 6 }); SND.play('hit_metal', { vol: 0.25 * hear(e), pitch: 9 }); L.fx.burst([e.x + 0.5, e.y + 1.1, e.z + 0.5], { colors: [colorOf(e.out), '#ffffff', '#ffb040'], count: 8, speed: 1.6, up: 2, life: 0.45, size: 0.06 }); break
      case 'busy': hud.deny(); SND.play('deny', { vol: 0.4 }); break
      case 'eat': sound('eat', 'heal', { vol: 0.5 }); view.swing('eat'); crumbs(e.key); break
      case 'full': hud.toast(X.full, 1.4); SND.play('deny', { vol: 0.4 }); break
      case 'needTool': hud.toast(X.needTool, 1.4); hud.deny(); SND.play('deny', { vol: 0.4 }); break
      case 'edge': hud.toast(X.edge, 1.4); break
      case 'hungry': if (clock - hungryAt > 15) { hungryAt = clock; hud.toast(X.hungry, 2) } break
      case 'jump': break
      case 'land': if (e.v > 5) SND.play('land', { vol: Math.min(0.8, 0.2 + e.v * 0.04) }); break
      case 'splash': SND.play('splash', { vol: 0.5 }); break
      case 'hurt': J.hurt(Math.min(2, e.dmg / 4), T.sounds.hurt ? { sound: false } : {}); file('hurt'); break
      case 'swing': if (!e.hit) SND.play('swing', { vol: 0.25 }); view.swing('hit'); break
      case 'hit': { const o = view.actorOf(e.id); if (o) L.fx.flash(o, '#ffffff', 0.1); sound('hit', 'hit_flesh', { vol: 0.5 }); L.fx.text([e.x, e.y + 0.4, e.z], '-' + Math.round(e.dmg), { color: '#ffffff', size: 20 }); break }
      case 'kill': { view.killed(e.id); if (e.why === 'hero') sound('kill', 'kill', { vol: 0.5 }); L.fx.burst([e.x, e.y + 0.8, e.z], { colors: e.why === 'dawn' ? ['#ffd98a', '#ffffff'] : ['#ffffff', P.danger], count: 12, speed: 3, up: 2, life: 0.6, shape: e.why === 'dawn' ? 'star' : 'spark' }); break }
      case 'attack': SND.play('swing', { vol: 0.35, pitch: 0.8 }); break
      case 'fuse': SND.play('click', { vol: 0.8 }); if (e.keg) { view.fx.tick(e); if (e.sec > 1 && hear(e) > 0.9) view.swing('place') } break
      case 'explode': {
        // Живой мир: обломки взрыва набора берут цвета выбитых блоков.
        // Взрыв набора рисует круглые клубы и камни, среди кубиков они чужие: свой взрыв из кубиков, от набора только
        // стоп-кадр, толчок камеры и тряска. Пыль кольцом в цвет выбитых блоков.
        const tones = e.cells ? view.fx.tones(e.cells) : null, s = Math.max(0.8, Math.min(2, e.r / 2.2)), k = hear(e), H = sim.S.hero
        blast.boom([e.x, e.y, e.z], e.r, tones)
        // The keg went off: its tip is done.
        hud.untoast(X.kegTip)
        J.hitstop(45 + 35 * Math.min(1, s) * k)
        J.kick([H.x - e.x, 0, H.z - e.z], 1.5 * s * k / (1 + Math.hypot(H.x - e.x, H.z - e.z) * 0.05)); J.zoom(0.035 * s * k)
        L.fx.shake(0.32 * s * k, 0.4)
        if (!file('explode')) SND.play('explode', { vol: Math.min(1, 0.7 + 0.3 * s) * k })
        // Осколки выбитых блоков и глыбы, грохот осыпи.
        if (e.cells) view.fx.boom(e)
        if (!e.cells || e.n > 12) SND.play('debris', { vol: 0.6 * k, delay: 0.12 })
        break
      }
      case 'dusk': hud.banner(X.dusk, '', false, 2.4); break
      case 'night': hud.banner(X.nightComes, X.night.replace('{n}', e.n), true, 2.8); sound('night', 'boss', { vol: 0.5 }); SND.music.intensity(0.85, 3); break
      case 'dawn': hud.banner(X.dawn, X.day.replace('{n}', e.day), false, 2.4); SND.play('fanfare', { vol: 0.5 }); SND.music.intensity(0.35, 3); break
      case 'goal': SND.play('levelup'); hud.banner(X.stepDone, e.text, false, 2.6); break
      case 'relic': J.pickup([e.x + 0.5, e.y + 0.8, e.z + 0.5], { text: N.relic, color: P.gold, name: 'powerup' }); hud.banner(X.relicGot.replace('{name}', N.relic), e.n + ' / ' + e.of, false, 2.4); break
      case 'fly': hud.toast(X.fly + (e.on ? ' ✓' : ' ✕'), 1); break
      case 'won': save(); later(() => finish(true), 1500); break
      case 'lost': J.slowmo(0.3, 0.8); later(() => finish(false), 1300); break
    }
  }
  function finish(won) {
    if (ended) return
    ended = true
    const S = sim.S
    results.push({ won, t: Math.round(S.t), score: S.score, day: S.day, broken: S.stats.broken, placed: S.stats.placed })
    const best = Math.max(G.store.get('best', 0), S.score)
    G.store.set('best', best)
    hud.show(false); panel(false); handShow(false)
    if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock()
    file(won ? 'win' : 'lose')
    // Неразрывный пробел между словом и числом: строка переносится только между частями, число не уходит одно вниз.
    const nb = '\u00a0', line = X.days + nb + S.day + ' · ' + X.broken + nb + S.stats.broken + ' · ' + X.placed + nb + S.stats.placed
    if (won) flow.win({ title: T.texts.win, subtitle: X.free + '. ' + line, score: S.score, best, sound: !T.sounds.win })
    else flow.over({ title: T.texts.lose, subtitle: line, score: S.score, best, sound: !T.sounds.lose })
  }

  // ---------- цикл и меню ----------
  const feelSafe = (e) => { try { feel(e) } catch (err) { console.warn('[blocks] ' + e.type, err) } }
  function update(dt) {
    if (ended) return
    // Окно открыто: мир стоит, но печь плавит дальше (полоса в окне идёт).
    if (!readInput()) { if (panelOpen && sim.stations.jobs.length) sim.stations.step(dt); hud.sync(dt, sim.goal.snap()); return }
    ext.step(dt, inp, feelSafe)
    const S = sim.S, H = S.hero
    hud.sync(dt, sim.goal.snap())
    // Шаги по блоку под ногами.
    if (H.ground && H.sp > 1) { stepD += H.sp * dt; if (stepD > (H.run ? 2.5 : 1.9)) { stepD = 0; const b = sim.world.blocks[sim.world.get(Math.floor(H.x), Math.floor(H.y - 0.1), Math.floor(H.z))]; if (!file('step', { vol: 0.3 })) SND.play(STEP[b && b.step] || 'step_grass', { vol: 0.28 }) } }
    if ((musicT -= dt) <= 0) { musicT = 2; const near = sim.mobs.near(1)[0]; if (S.phase === 'night' || near) SND.music.intensity(near && near.d < 10 ? 1 : 0.8, 2) }
    // Есть что создать: число на кнопке рюкзака, первый раз подсказка.
    if (!creative && (craftT -= dt) <= 0) { craftT = 0.5; const n = sim.craftable().length; if (pad && pad.set) pad.set('inv', { count: n || null }); if (n && !craftSaid) { craftSaid = true; hud.toast(X.canCraft, 3) } }
    // Сохранение: раз в 12 с, когда мир менялся. Пока в живом мире что-то падает, течёт или горит фитиль, ждём
    // (до 24 с): сохранение доводит всё до покоя разом (sim.exportSave), на глазах это было бы рывком.
    if (S.t - savedAt > 12 && (sim.world.edits.size !== savedEdits || S.t - savedAt > 40) && (!sim.phys.busy() || S.t - savedAt > 24)) save()
  }
  function render(dt) {
    clock += dt
    view.sync(dt, clock)
    blast.sync(dt)
    L.render()
  }
  function begin(name) {
    clearTimeout(endTimer)
    ended = false
    G.time.reset()
    hud.show(true)
    handShow(true)
    ext.begin(name || '')
    const g = sim.goal.cur()
    hud.banner(g ? goalText(T, g, 0).replace(/\s*0\/\d+$/, '') : X.sandbox, T.subtitle || (g ? X.step.replace('{n}', sim.S.goal.i + 1).replace('{m}', T.goals.length) : X.intro), false, 3.2)
    SND.music.intensity(sim.S.phase === 'night' ? 0.8 : 0.35, 1)
  }
  // Рука от первого лица висит на камере: в главном меню камера облетает мир, руки в кадре нет.
  const handShow = (v) => { if (view.hand) view.hand.group.visible = !!v }
  // Новый мир: зерно темы (или прежнее зерно игрока) со сдвигом, сохранение стёрто. seed: зерно из окна нового мира.
  function freshWorld(seed) {
    wipe()
    if (seed) sim.reset(0, null, { seed }); else sim.reset(sim.S.run + 1, null, { seed: sim.S.seed })
    view.reset(); blast.reset()
    begin('')
    save()
  }
  // Чем закончилось прошлое: меню (продолжаем), пауза и «Начать заново» (новый мир), гибель (возврат), победа (свободная игра).
  let last = 'menu', flow = null
  function start() {
    const how = last
    last = 'play'
    // Игрок выбрал другой режим: страница уже перезагружается.
    if (wm.leaving) return
    // Restart from the pause erases the world: with the world menu it asks first (the seed window with a warning;
    // Close keeps this world). A theme without the world menu restarts at once, as before.
    if (how === 'pause') { if (!wm.confirm || !wm.confirm()) return freshWorld(); begin(''); hud.hush(); return }
    if (sim.S.lost) { sim.respawn(); begin('respawn') }
    else if (sim.S.won) { sim.setFree(); begin('free') }
    else begin('')
    // «Новый мир» в меню: окно с зерном, мир стоит, пока оно открыто.
    // The goal banner of this start would shine through the seed window: it waits for the new world (begin again).
    if (wm.start()) hud.hush()
  }
  function focus(name) {
    if (!sim.focus(name)) return
    view.reset(); blast.reset()
    begin(name)
  }
  const loop = G.loop(update, render)
  const keys = creative ? X.keys.concat(X.keysFly) : X.keys
  // Меню мира (тема с worldMenu или двумя modes): плитки «Режим» и «Мир», окно зерна, перезагрузка в другой режим.
  const wm = worldMenu(G, T, rawMenu, { modes: base.theme.modes, hasSave: () => !!G.store.get(KEY, null), fresh: (seed) => freshWorld(seed), look: L.look, palette: P })
  flow = G.flow({
    title: T.title, subtitle: T.subtitle || X.intro, controls: G.isTouch ? X.touch : keys, lang: T.lang, loop, music: T.music, orientation: 'landscape', start,
    menu: () => { clearTimeout(endTimer); last = 'menu'; hud.show(false); handShow(false); panel(false); wm.close() },
    // Пауза, меню и итог: мир сохраняется; запоминаем, откуда придёт следующий старт.
    pause: () => { if (!flow) return; wm.close(); panel(false); const s = flow.state; if (s === 'pause') { last = 'pause'; ext.pause(true) } else if (s === 'over' || s === 'win') last = s; if (!sim.S.lost) save() },
    resume: () => { last = 'play'; ext.pause(false) },
    // Главное меню: взгляд медленно ходит по миру (вид от первого лица).
    mainMenu: G.title ? G.title.of(rawMenu, { scene: G.title.orbit(L, { mode: 'look' }), ...wm.menu }) : undefined,
  })
  // После смены режима страница перезагрузилась: игра начинается сама, без второго нажатия «Играть».
  wm.resume()

  // ---------- проверка ботом: те же клавиши и тот же поворот взгляда, что у игрока ----------
  G.test.state(() => Object.assign(sim.snapshot(), { warnings: warnings.slice(0, 4), panel: panelOpen }))
  for (const n of sim.focusNames) G.test.focus(n, () => focus(n))
  G.test.autoplay(async (bot) => {
    botOn = true
    const ai = makeBot(bot.skill == null ? 1 : bot.skill), held = {}, t0 = performance.now()
    const set = (a, on) => { if (!!held[a] !== !!on) { held[a] = !!on; bot.hold(a, !!on) } }
    const free = () => { for (const a of Object.keys(held)) set(a, false) }
    let sandbox = false
    for (let s = bot.state(); s && !s.won && !s.lost; s = bot.state()) {
      // Окно рюкзака открыто (его могла открыть дымовая проверка клавишей E): мир стоит, сначала закрыть.
      if (s.panel) { free(); await bot.press('inv', 40); await bot.wait(150); continue }
      const d = ai.decide(s, (performance.now() - t0) / 1000)
      if (d.done) { sandbox = true; break }
      for (const a of ['up', 'down', 'left', 'right']) set(a, d[a])
      set('jump', d.jump); set('run', d.run); set('digKey', d.dig); set('useKey', d.use)
      if (d.dyaw || d.dpitch) bot.look(-d.dyaw / SENS, -d.dpitch / SENS)
      if (d.slot !== undefined) await bot.press('s' + (d.slot + 1), 40)
      // Рецепт: открыть рюкзак, цифра рецепта, закрыть. Предмет из рюкзака в руку: щелчок по его месту в окне.
      // Рецепт дальше девятого (со станками список длиннее): щелчок по его строке в окне.
      if (d.craft !== undefined) {
        free(); await bot.press('inv', 40); await bot.wait(140)
        if (d.craft < HOT) await bot.press('s' + (d.craft + 1), 40)
        else { const p = hud.recipeRect(d.craft); if (p) await bot.tap(p[0], p[1]) }
        await bot.wait(140); if (panelOpen) await bot.press('inv', 40)
      }
      if (d.swap) { free(); await bot.press('inv', 40); await bot.wait(160); const p = hud.slotRect(d.swap[0]); if (p) await bot.tap(p[0], p[1]); await bot.wait(120); if (panelOpen) await bot.press('inv', 40) }
      await bot.wait(50)
    }
    free()
    botOn = false
    const end = bot.state()
    return sandbox || (end && end.won) ? 'win' : 'lose'
  })

  // Прогрев шейдеров под меню. Осколки, выпавшие предметы, трещины и бочонок рисуются один раз точкой перед камерой:
  // иначе первый удар по блоку и первый взрыв дают заминку (шейдер собирается при первой отрисовке).
  try { L.renderer.compile(L.scene, L.camera) } catch (_) {}
  view.sync(0, 0)
  view.fx.warm(true)
  blast.warm(true)
  try { L.render() } catch (_) {}
  view.fx.warm(false)
  blast.warm(false)
  if (flow.state !== 'play') handShow(false)
  const api = { theme: T, warnings, L, sim, view, hud, flow, loop, results, focus, save, SENS, atlas, blast, beasts: view.ready, real: RL, worldMenu: wm }
  ext.attach(api)
  globalThis.__blocks = api
  return api
}

export default blocks
