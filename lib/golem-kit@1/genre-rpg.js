/*
 * genre-rpg.js: движок жанра «2D экшен-RPG, вид сверху» для бесплатных игр Golem (Дима 27.11.2026, этап 6 плана
 * docs/golem-engine-godot-2026-11-27.md: просьбы «ролевая, как Diablo» раньше писались с нуля на Phaser и выходили
 * шариками). Агент пишет тему, а не игру.
 *
 *   <script src="/lib/golem-kit@1/golem-kit.js"></script><script src="/lib/phaser@4.2.1/phaser.min.js"></script>
 *   <script src="/lib/golem-kit@1/look2d.js"></script><script src="/lib/golem-kit@1/vfx.js"></script>
 *   import { rpg } from '/lib/golem-kit@1/genre-rpg.js'
 *   const game = rpg({ theme: { title, lang, style, setting, camera, combat, hero, weapons, enemies, boss, chapters, loot, levels, texts, music, sounds } })
 *
 * Камера темы: three4 (сверху в три четверти) или iso (изометрия): проекция и поворот ввода в genre-iso.js, стик и
 * WASD ведут героя относительно экрана. Бой темы: melee, shoot (2D-шутер сверху: genre-rpg-guns.js) или both.
 *
 * Тема проверяется genre-rpg-theme.js, правила RPG без DOM genre-rpg-rules.js (добыча, опыт, сумка, зелья, этапы
 * задания, сохранение), мир по клеткам genre-rpg-world.js, бой genre-rpg-sim.js, главы и свой код игры
 * genre-rpg-run.js, бот genre-rpg-bot.js, вид genre-rpg-view.js (персонажи genre-rpg-art.js, земля и предметы
 * genre-rpg-tiles.js), экран и сумка genre-rpg-hud.js. Здесь: загрузка Phaser и look2d, если их тегов нет; сцена и
 * раскладка под телефон и компьютер; ввод с клавиш, мыши и кнопок Golem.touch; окна перед главой и после; прогресс
 * в Golem.store; меню и музыка Golem.flow с накалом у боя и вожака (за главным меню стоит глава, с которой начнётся
 * игра, камера медленно ходит, «Играть» берёт её без второй сборки); звуки темы с запасным синтезом;
 * Golem.test.state, точки проверки и встроенный Golem.test.autoplay (те же кнопки, что у игрока).
 *
 * Свой код игры (одинаково во всех движках): game.on(name, fn), game.every(fn), game.state(), game.add(obj, at),
 * game.act.<глагол>(...), game.hud.line(id, text); подробно в genre-rpg-run.js.
 *
 * Приёмы из демо Godot (MIT, (c) Godot Engine contributors, текст лицензии в конце файла): серия ударов с окном
 * ввода (2d/finite_state_machine), стороны спрайта по углу и глубина по нижнему краю (2d/isometric), путь по клеткам
 * (2d/navigation_astar), тёмный слой и пятна света (2d/lights_and_shadows). Картинки демо не берём, всё рисует код.
 */
import { normalizeTheme, fill, goalLine, controlsOf } from './genre-rpg-theme.js'
import { createGame, makeApi } from './genre-rpg-run.js'
import { makeBot, keysOf } from './genre-rpg-bot.js'
import { makeView, menuSpot } from './genre-rpg-view.js'
import { makeHud } from './genre-rpg-hud.js'
import { heroIcon } from './genre-rpg-art.js'
import { makeIcons } from './genre-rpg-tiles.js'
import { FOCUS, ROLL } from './genre-rpg-sim.js'
import { makeLines } from './genre-topdown-hooks.js'
import { stickToWorld, ISO_ANGLE } from './genre-iso.js'

const RETRO = new Set(['8bit', '16bit', '32bit'])
export { FOCUS }

function load(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('rpg: cannot load ' + src)); document.head.appendChild(s) }) }
async function need(G, T) {
  const here = (f) => new URL(f, import.meta.url).href
  if (!globalThis.Phaser) await load(here('../phaser@4.2.1/phaser.min.js'))
  if (!G.look2d) await load(here('look2d.js'))
  if (G.look2d.extras) await G.look2d.extras() // Phaser 4: свет, эффекты, шум, листы спрайтов (look2d-*.js)
  if (!G.juice2d) await load(here('juice2d.js'))
  if (RETRO.has(T.style) && !G.retro) await load(here('look-retro.js'))
  if (!G.vfx) await load(here('vfx.js')).catch(() => {})
  // Свои пиксельные фигуры темы рисует Golem.px (vfx.js): ядро до сцены; не загрузилось: холст сам.
  if (G.px && G.px.load && (T.hero.px || T.enemies.some((f) => f.px) || T.chapters.some((c) => c.boss.px))) await G.px.load().catch(() => {})
}

export function rpg(opts = {}) {
  const G = globalThis.Golem
  if (!G || !G.loop) throw new Error('rpg: include /lib/golem-kit@1/golem-kit.js first')
  const { theme: T, warnings } = normalizeTheme(opts && opts.theme !== undefined ? opts.theme : opts)
  // Выключатели графики Phaser 4 (look2d-*.js): light, post (эффекты), noise (шум), sprites (листы с 3D-моделей).
  { const raw = opts && opts.theme !== undefined ? opts.theme : opts; if (raw && typeof raw === 'object') for (const k of ['light', 'post', 'noise', 'sprites']) if (typeof raw[k] === 'boolean') T[k] = raw[k] }
  // Главное меню (golem-title.js): theme.menu как есть, проверяет набор.
  { const raw = opts && opts.theme !== undefined ? opts.theme : opts; if (raw && typeof raw === 'object' && raw.menu !== undefined) T.menu = raw.menu }
  if (warnings.length) console.warn('[rpg] theme: ' + warnings.join('; '))
  document.documentElement.lang = T.lang
  document.title = T.title
  // Прогресс: глава и герой (уровень, вещи) в Golem.store.
  let hsh = 7
  for (const ch of T.title + T.chapters.length + T.setting) hsh = (hsh * 31 + ch.charCodeAt(0)) >>> 0
  const KEY = 'rpg-' + hsh.toString(36)
  const io = { say: null, add: null, onChapter: null, draw: null }
  const lines = makeLines((list) => { if (io.draw) io.draw(list) })
  const game = createGame(T, {
    seed: 1, lines, say: (t) => { if (io.say) io.say(t) }, add: (obj, at) => (io.add ? io.add(obj, at) : null), onChapter: (sim, i, how) => { if (io.onChapter) io.onChapter(sim, i, how) },
    load: () => G.store.get(KEY, null), save: (d) => G.store.set(KEY, d),
  })
  game.load()
  const api = Object.assign(makeApi(game), { theme: T, warnings })
  globalThis.__rpg = api
  const ok = G.look2d && globalThis.Phaser && G.juice2d && G.vfx && (!RETRO.has(T.style) || G.retro)
  const ownPx = T.hero.px || T.enemies.some((f) => f.px) || T.chapters.some((c) => c.boss.px)
  api.ready = (ok && !(ownPx && G.px && !G.px.ready) ? Promise.resolve() : G.loading ? G.loading(need(G, T)) : need(G, T)).then(() => Promise.all([G.sprites2d && G.sprites2d.ready(T), G.flora2d && T.trees2d !== false && G.flora2d.ready({ flora: 'top' }).catch(() => false)])).then(() => run(G, T, warnings, api, game, io, lines)).catch((e) => { console.error('[rpg]', e) })
  return api
}

function run(G, T, warnings, api, game, io, lines) {
  const Ph = globalThis.Phaser, SND = G.sound, X = T.texts, n = T.chapters.length
  const look = G.look2d.use({ style: T.style, setting: T.setting, light: T.light, post: T.post, noise: T.noise })
  const icons = makeIcons(T, look), face = heroIcon(T, look, 160).toDataURL()
  const ctl = controlsOf(T), camAngle = T.camera === 'iso' ? ISO_ANGLE : 0, shootOn = T.combat !== 'melee', meleeOn = T.combat !== 'shoot'
  let scene = null, view = null, phase = 'menu', paused = false, heat = 0.4, best = G.store.get('best', 0), pickAt = null
  const hud = makeHud(T, look, icons, {
    portrait: face, onBag: () => toggleBag(), stick: ctl.stick,
    bag: { hero: () => game.hero, stats: () => game.rules.stats(game.hero), equip: (id) => game.bag.equip(id), sell: (id) => game.bag.sell(id), buyPotion: () => game.bag.buyPotion() },
    onBagChange: (open) => { if (!open && phase === 'result') result() },
  })
  io.draw = (list) => hud.lines(list)
  io.draw(Object.values(lines.lines))

  // ---------- звук ----------
  if (SND.preload && Object.keys(T.sounds).length) SND.preload(Object.values(T.sounds))
  const eng = { fast: false, low: false }
  // Файл звука темы уходит в сведение с ключом события: по нему audio-voices.js берёт роль (оружие, удар, экран).
  const file = (k, o) => { if (!T.sounds[k] || !SND.playFile) return false; SND.playFile(T.sounds[k], { event: k, ...o }); return true }
  eng.sound = (k, name, o) => { if (eng.fast) return; if (!file(k, o)) SND.play(name, o) }
  eng.toast = (t, sec) => { if (!eng.fast && t) hud.toast(t, sec) }
  io.say = (t) => eng.toast(t, 1.8)
  io.add = (obj, at) => (view ? view.add(obj, at) : null)
  // Глава под меню и старт той же главы ('same'): вид уже построен, только камера на герое.
  io.onChapter = (sim, i, how) => { if (!view) return; if (how !== 'menu') { view.menu(false); tour.view = null } if (how !== 'same' || view.sim !== sim) view.build(sim) }
  const chapterTitle = (i) => fill(X.chapter, { n: i + 1 }) + ': ' + T.chapters[i].name
  const goalText = () => { const g = game.sim.S.goals; return goalLine(T, game.cur, g.stage === 'quest' ? '' : g.stage, g.have, g.need) }

  // ---------- Phaser ----------
  const pixStyle = look.style2d === 'pixel' || !!look.retro
  const retro = !!look.retro && G.retro && G.retro.phaser
  function dims() {
    const w = innerWidth || 960, hh = innerHeight || 540, a = Math.max(0.42, Math.min(2.4, w / hh))
    if (retro && G.retro.size) { const s = G.retro.size(T.style, a); return { w: s.w, h: s.h, a } }
    // Слабое устройство и программная графика: холст мельче, кадр ровнее.
    const tier = G.quality ? G.quality.tier : 'high', top = tier === 'low' ? 432 : tier === 'mid' ? 600 : 720
    const short = Math.round(Math.min(top, Math.max(400, Math.min(w, hh) * Math.min(2, devicePixelRatio || 1))))
    return a >= 1 ? { w: Math.round(short * a), h: short, a } : { w: short, h: Math.round(short / a), a }
  }
  class Scene extends Ph.Scene {
    constructor() { super('rpg') }
    create() { onCreate(this) }
    update(t, d) {
      if (!view || !game.sim) return
      if (phase === 'menu') { menuFrame(Math.min(0.1, d / 1000)); return }
      view.update((d / 1000) * (G.time ? G.time.scale : 1) * (hud.open || hud.bagOpen ? 0 : 1))
    }
  }
  // Фон главного меню (Golem.flow mainMenu.scene): глава, с которой начнётся игра, стоит (бой не идёт), но рисуется
  // живой (кадры героя и врагов, огонь, свет), туман прозрачнее; герой в пустой части экрана между надписями меню,
  // камера медленно ходит вокруг. После «Играть» камера снова ровно на герое, туман как был.
  const tour = { on: false, t: 0, spotT: 0, bx: 0, by: 0, view: null }
  const still = () => { try { return !!(globalThis.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) } catch (_) { return false } }
  function spot() {
    const box = document.querySelector('.golem-screen.gt'), cv = phaser.canvas
    if (!box || !cv) return
    const r = cv.getBoundingClientRect(), rects = []
    for (const e of box.querySelectorAll('.gt-name, .gt-tag, .gt-stats, .gt-press, .gt-nav button, .gt-strip .gt-card')) if (e.offsetParent && !e.closest('.gt-panel')) rects.push(e.getBoundingClientRect())
    const s = menuSpot(rects, innerWidth, innerHeight), W = phaser.scale.width, H = phaser.scale.height
    if (!(r.width > 0 && r.height > 0)) return
    tour.bx = (0.5 - (s.fx * innerWidth - r.left) / r.width) * W / view.ts
    tour.by = (0.5 - (s.fy * innerHeight - r.top) / r.height) * H / view.ts
  }
  // Без движения (prefers-reduced-motion): герой сразу в пустой части экрана, камера стоит.
  function menuFrame(dt) {
    if (tour.on) {
      if (tour.view !== view) { tour.view = view; view.menu(true); tour.spotT = 0 }
      tour.t += dt
      if ((tour.spotT -= dt) <= 0) { tour.spotT = 0.5; try { spot() } catch (e) { console.warn('[rpg] menu spot', e) } }
      const k = tour.still ? 1 : Math.min(1, tour.t / 1.6), e = k * k * (3 - 2 * k), w = (p) => (tour.still ? 0 : Math.sin((tour.t * 2 * Math.PI) / p))
      view.tour(tour.bx * e + w(26) * 1.1, tour.by * e + w(37) * 0.5)
    }
    view.update(dt)
  }
  function menuScene() {
    try { game.preview(pickAt != null ? pickAt : game.at) } catch (e) { console.warn('[rpg] menu scene', e) }
    if (scene) scene.scene.resume()
  }
  const backdrop = {
    start() { Object.assign(tour, { on: true, still: still(), t: 0, spotT: 0, view: null }); if (scene) scene.scene.resume() },
    stop() { tour.on = false; tour.view = null; if (view) view.menu(false) },
  }
  const d0 = dims()
  const soft = !!(G.quality && G.quality.soft) && !retro
  let cfg = { type: soft ? Ph.CANVAS : Ph.AUTO, backgroundColor: look.palette.ink, banner: false, audio: { noAudio: true }, scale: { mode: Ph.Scale.FIT, autoCenter: Ph.Scale.CENTER_BOTH, width: d0.w, height: d0.h }, render: { antialias: !pixStyle, pixelArt: pixStyle, roundPixels: pixStyle }, scene: [Scene] }
  if (retro) cfg = G.retro.phaser(T.style, cfg, { aspect: d0.a })
  const phaser = new Ph.Game(cfg)
  function onCreate(sc) {
    scene = sc
    eng.low = !!(G.quality && G.quality.tier === 'low')
    const L = G.look2d(sc, { bg: false, air: false, tilt: true, flora: T.trees2d === false ? false : 'top' })
    // Ночные сеттинги (киберпанк, космос): тьму кладёт сама карта, поверх неё виньетка и контраст стиля гасили бойцов.
    if (look.night && L.post && L.post.fx) { const { vignette: v, grade: g } = L.post.fx; if (v) v.strength = Math.min(v.strength, 0.12); if (g) g.active = false }
    view = makeView(sc, L, T, eng, icons)
    if (game.sim) view.build(game.sim)
    if (paused && phase !== 'menu') sc.scene.pause()
  }

  // ---------- окна ----------
  function intro(i) {
    phase = 'intro'
    game.startChapter(i)
    game.phase = 'intro'
    hud.show('level')
    SND.music.intensity(0.35, 1)
    const C = T.chapters[i]
    hud.panel({ title: chapterTitle(i), who: { img: face, name: heroLine(), text: goalLine(T, i, '', 0) }, list: C.quest.type === 'boss' ? [] : [fill(X.qBoss, { name: C.boss.name })], buttons: [{ text: X.play, on: play }] })
  }
  const heroLine = () => T.hero.name + (T.rpg.levels ? ' · ' + X.lvl + ' ' + game.hero.level : '')
  function play() { phase = 'play'; game.phase = 'play'; heat = 0.45; SND.music.intensity(heat, 1); if (!eng.fast) hud.banner(chapterTitle(game.cur), goalText(), false, 1.8) }
  function result() {
    const st = game.rules.stats(game.hero), i = game.cur
    hud.panel({
      title: X.cleared, who: { img: face, name: heroLine(), text: X.dmg + ' ' + st.dmg + ' · ' + X.armor + ' ' + st.armor + ' · ' + X.hp + ' ' + st.maxHp },
      list: [X.gold + ': ' + game.hero.gold + ' · ' + X.potion + ': ' + game.hero.potions], buttons: [{ text: X.next, on: () => intro(i + 1) }].concat(T.rpg.loot ? [{ text: X.bag, alt: true, on: () => hud.bag(true) }] : []),
    })
  }
  function onOver() {
    const S = game.sim.S
    if (game.phase === 'done') {
      phase = 'done'; hud.show('none')
      const score = game.total.score
      if (score > best) { best = score; G.store.set('best', best) }
      flow.win({ title: X.win, subtitle: heroLine(), score, best, sound: !T.sounds.win })
      file('win')
      return
    }
    if (game.phase === 'result') { phase = 'result'; SND.music.intensity(0.35, 1.5); result(); return }
    phase = 'fail'
    eng.sound('lose', 'loss', { vol: 0.7 })
    SND.music.intensity(0.3, 1)
    hud.panel({ title: X.lost, who: { img: face, name: T.hero.name, text: goalText() }, list: [X.kills + ': ' + (game.total.kills + S.kills)], buttons: [{ text: X.retry, on: () => intro(game.cur) }, { text: X.menu, alt: true, on: () => flow.menu() }] })
  }
  function toggleBag() { if (!T.rpg.loot || (phase !== 'play' && phase !== 'result')) return; if (hud.open && phase === 'play') return; hud.bag() }

  // ---------- события боя: экран и музыка (картинку и звук даёт вид) ----------
  function onEvent(e) {
    if (view) view.feel(e)
    if (eng.fast) return
    switch (e.type) {
      case 'bossStart': hud.banner(X.boss, e.name, true, 2.2); heat = 1; SND.music.intensity(1, 1); if (SND.music.cue) SND.music.cue('boss'); break
      case 'bossDown': hud.banner(X.bossDown, X.qChest, false, 2.4); SND.music.intensity(0.4, 2); break
      case 'gate': hud.banner(X.gate, fill(X.qBoss, { name: T.chapters[game.cur].boss.name }), false, 2.4); break
      case 'locked': eng.toast(X.locked + ': ' + goalText(), 1.8); break
      // Новый уровень пишет вид над героем (genre-rpg-view.js); второй надписи плашкой нет.
      case 'pickup': if (e.what === 'gun' && e.got) eng.toast(e.name, 1.6); else if (e.item) eng.toast(e.equipped ? fill(X.equipped, { name: e.item.name }) : e.sold ? X.bagFull + ': ' + e.sold.name : e.item.name + (e.better ? ' · ' + X.better : ''), 1.6); break
      case 'chest': eng.toast(X.loot + ': ' + e.items.map((r) => r.item.name).join(', '), 2.4); break
      case 'equip': hud.refresh(); break
      case 'swap': eng.toast(e.name, 1.1); break
      case 'empty': eng.toast(X.noAmmo, 1); break
    }
  }

  // ---------- ввод ----------
  // Мышь на компьютере: в ближнем бою удар, в стрельбе огонь (удар тогда на J). В стрельбе без ближнего боя J тоже огонь.
  G.input.bind({
    attack: !meleeOn ? [] : shootOn || G.isTouch ? ['KeyJ', 'KeyX'] : ['KeyJ', 'KeyX', 'Mouse0'], fire: !shootOn ? [] : meleeOn ? ['Mouse0', 'KeyK'] : ['Mouse0', 'KeyK', 'KeyJ', 'KeyX'],
    roll: shootOn ? ['Space', 'ShiftLeft', 'ShiftRight'] : ['Space', 'ShiftLeft', 'ShiftRight', 'KeyK'], potion: ['KeyQ', 'KeyH'], bag: ['KeyI', 'KeyB'], reload: ['KeyR'], swap: ['KeyE'], go: ['Enter', 'NumpadEnter'],
  })
  const pad = G.touch ? G.touch({ joystick: 'left', buttons: ctl.buttons }) : null
  // Мышь: прицел идёт за указателем, пока им водят или держат кнопку; огонь с клавиши без мыши целится сам.
  let mouseT = -9, mouseDown = false, walk = null, stickWas = false
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') mouseT = performance.now() })
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') { mouseDown = true; mouseT = performance.now() } })
  addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse') mouseDown = false })
  const WV = [0, 0]
  function readInput(dt) {
    const I = G.input, a = I.axis(), Hs = game.sim.S.hero
    // Стик и клавиши относительно экрана: в изометрии «вверх» это вверх по экрану (поворот на угол камеры).
    stickToWorld(a.x, a.y, camAngle, WV)
    const inp = { mx: WV[0], my: WV[1], attack: I.pressed('attack'), roll: I.pressed('roll'), potion: I.pressed('potion'), fire: I.down('fire'), shoot: I.pressed('fire'), reload: I.pressed('reload'), swap: I.pressed('swap'), stick: false, aimX: 0, aimY: 0 }
    // Касание по карте (телефон): герой идёт к точке, пока не дошёл или не взялись за стик.
    const tp = view.takeTap()
    if (tp && !hud.aim.on) walk = { x: tp.x, y: tp.y, t: 4 }
    if (Math.hypot(a.x, a.y) > 0.2) walk = null
    else if (walk) { const dx = walk.x - Hs.x, dy = walk.y - Hs.y, d = Math.hypot(dx, dy); if (d < 0.35 || (walk.t -= dt) <= 0) walk = null; else { inp.mx = dx / d; inp.my = dy / d } }
    // Прицел: правый стик телефона (тянешь: целишься и стреляешь) или мышь; иначе игра целится сама.
    if (shootOn && hud.aim.on) { stickToWorld(hud.aim.x, hud.aim.y, camAngle, WV); inp.aimX = WV[0]; inp.aimY = WV[1]; inp.fire = true; inp.stick = true; inp.shoot = !stickWas }
    else if (!G.isTouch && (mouseDown || performance.now() - mouseT < 2500) && (shootOn || inp.attack)) { const p = view.pointer(); if (p) { inp.aimX = p.x - Hs.x; inp.aimY = p.y - Hs.y } }
    stickWas = hud.aim.on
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
  let acc = 0
  const STEP = 1 / 60
  function update(dt) {
    placeHud()
    const I = G.input
    if (I.pressed('bag')) toggleBag()
    if (hud.bagOpen) {
      if (I.pressed('left')) hud.bagMove(-1, 0); if (I.pressed('right')) hud.bagMove(1, 0); if (I.pressed('up')) hud.bagMove(0, -1); if (I.pressed('down')) hud.bagMove(0, 1)
      if (I.pressed('go')) hud.bagUse()
    } else if (hud.open && (I.pressed('go') || I.pressed('roll'))) hud.primary()
    const sim = game.sim
    if (phase === 'play' && sim && !hud.open && !hud.bagOpen && view) {
      acc = Math.min(acc + dt, STEP * 4)
      const inp = readInput(dt)
      // Нажатия ждут ближайшего шага игры: на экране 120 и 144 Гц половина кадров без шага, удар терялся.
      for (const k of TAPS) if (inp[k]) tap[k] = true
      let first = true
      while (acc >= STEP) {
        acc -= STEP
        game.step(STEP, first ? { ...inp, ...tap } : { mx: inp.mx, my: inp.my, fire: inp.fire, stick: inp.stick, aimX: inp.aimX, aimY: inp.aimY }, onEvent)
        if (first) for (const k of TAPS) tap[k] = false
        first = false
        if (game.phase !== 'play') { onOver(); break }
      }
      // Накал музыки: бой рядом громче, у вожака полный.
      const S = sim.S, Hs = S.hero
      const k = S.boss.alive && S.boss.awake ? 1 : Math.min(0.85, 0.42 + S.foes.filter((f) => f.alive && f.awake && Math.hypot(f.x - Hs.x, f.y - Hs.y) < 7).length * 0.12)
      if (Math.abs(k - heat) > 0.1) { heat = k; SND.music.intensity(k, 1.2) }
      if (phase === 'play') { hud.sync(dt, sim.snapshot(), goalText()); hud.map(sim, view.proj, dt) }
      if (pad && pad.set) { pad.set('roll', { cooldown: Math.max(0, Hs.rollCd) / ROLL.cd }); pad.set('potion', { count: game.hero.potions }); if (shootOn) { const g = sim.guns.info(); pad.set('reload', { cooldown: g.reloading }); pad.set('swap', { hidden: g.owned < 2 }) } }
    } else { hud.sync(dt, null); for (const k of TAPS) tap[k] = false }
  }
  const TAPS = ['attack', 'roll', 'potion', 'shoot', 'reload', 'swap'], tap = {}
  const loop = G.loop(update, () => {})
  const flow = G.flow({
    title: T.title, subtitle: T.subtitle || X.intro, controls: G.isTouch ? ctl.touch : ctl.keys, lang: T.lang, loop, music: T.music, orientation: 'landscape',
    start() {
      if (phase === 'play' && game.sim) { intro(game.cur); return }
      if (phase === 'done') game.reset()
      game.hooks.emit('start', { levels: n, level: game.at + 1 })
      const at = pickAt != null ? pickAt : game.at
      pickAt = null
      intro(at)
    },
    // Главное меню: главы с именами (открыты до текущей), старт с выбранной; фон: глава, с которой начнётся игра.
    mainMenu: G.title ? G.title.of(T.menu, {
      unit: 'chapter', scene: backdrop,
      levels: n < 2 ? undefined : () => T.chapters.map((c, i) => ({ name: c.name, locked: i > Math.min(game.at, n - 1), cur: i === Math.min(game.at, n - 1) })),
      pick: (i) => { pickAt = Math.max(0, Math.min(n - 1, i | 0)) },
    }) : undefined,
    menu() { phase = 'menu'; hud.close(); hud.show('none'); menuScene() },
    pause() { paused = true; game.pause(true); if (scene && !scene.scene.isPaused()) scene.scene.pause() },
    resume() { paused = false; game.pause(false); if (scene) scene.scene.resume() },
  })

  // ---------- точки проверки ----------
  // half: половина задания, danger: четверть здоровья, boss: у вожака, chest: у сундука, last: последняя глава.
  function focus(name) {
    if (!FOCUS.includes(name)) return false
    hud.close()
    game.startChapter(name === 'last' ? n - 1 : Math.min(game.at, n - 1)); phase = 'play'; game.phase = 'play'
    game.sim.place(name)
    if (view) view.build(game.sim)
    hud.show('level')
    return true
  }
  for (const f of FOCUS) G.test.focus(f, () => focus(f))

  // ---------- проверка ботом: те же кнопки, что у игрока ----------
  G.test.state(() => {
    const s = game.sim ? game.sim.snapshot() : null
    return Object.assign({}, s || {}, { phase, level: game.cur + 1, levels: n, progress: game.at, panel: hud.open, bagOpen: hud.bagOpen, chapterWon: !!(s && s.won), score: game.total.score + (s ? s.score : 0), won: phase === 'done', lost: false, warnings: warnings.slice(0, 4) })
  })
  G.test.autoplay(async (bot) => {
    const ai = makeBot(bot.skill == null ? 1 : bot.skill), held = {}
    const hold = (a, on) => { if (!!held[a] !== !!on) { held[a] = !!on; bot.hold(a, !!on) } }
    const free = () => { for (const a in held) hold(a, false) }
    for (let k = 0; k < 400000; k++) {
      if (phase === 'done') { free(); return 'win' }
      if (flow.state !== 'play') { await bot.wait(80); continue }
      const s = bot.state()
      // Сумка: Enter надевает лучшую вещь, лучше нет: закрыть.
      if (s.bagOpen) { free(); await bot.press(s.better ? 'go' : 'bag', 50); await bot.wait(140); continue }
      if (phase !== 'play' || s.panel || !game.sim) { free(); await bot.press('go', 60); await bot.wait(200); continue }
      if (s.over) { await bot.wait(60); continue }
      const d = ai.decide(s, 0.05)
      if (d.equip) { free(); await bot.press('bag', 50); await bot.wait(140); continue }
      // Клавиши экрана: направление бота в мире поворачивается углом камеры. Огонь нажатиями: одиночному оружию
      // нужно нажатие на выстрел, автомату хватает того, что кнопка почти всё время зажата.
      const keys = keysOf(d, camAngle)
      for (const a of ['left', 'right', 'up', 'down']) hold(a, keys[a])
      if (d.fire) bot.press('fire', 45)
      if (d.attack) bot.press('attack', 40)
      if (d.roll) bot.press('roll', 40)
      if (d.potion) bot.press('potion', 40)
      await bot.wait(50)
    }
    free()
    return phase === 'done' ? 'win' : 'lose'
  })

  Object.assign(api, { hud, flow, loop, phaser, eng, focus, pad, game, look, reset() { game.reset(); if (phase === 'menu') menuScene() } })
  api.hud.line = (id, text) => lines.line(id, text)
  const live = { mode: () => phase, view: () => view, scene: () => scene, sim: () => game.sim }
  for (const [k, get] of Object.entries(live)) Object.defineProperty(api, k, { get, enumerable: true, configurable: true })
  return api
}

export default rpg

/*
 * Приёмы серии ударов, сторон спрайта, пути по клеткам и света взяты из демо Godot Engine
 * (https://github.com/godotengine/godot-demo-projects), лицензия MIT:
 *
 * MIT License
 *
 * Copyright (c) 2014-present Godot Engine contributors.
 * Copyright (c) 2007-2014 Juan Linietsky, Ariel Manzur.
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
