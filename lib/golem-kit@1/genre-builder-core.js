/*
 * genre-builder-core.js: общий ход движка «стройка» (genre-builder.js) для обоих видов, 3D (look3d) и 2D (Phaser):
 * ввод (мышь, клавиши, пальцы), действия игрока, отклик на каждое событие игры звуком и надписями экрана (картинку
 * отклика рисует вид: V.feel), цикл, меню Golem.flow, музыка по накалу, Golem.test.state, точки проверки и встроенный
 * Golem.test.autoplay (бот жмёт те же клавиши, что игрок). Один код на оба вида (Дима 26.11.2026: 2D та же механика,
 * меняется только картинка), поэтому ввод, бот и свой код в 2D и 3D одинаковы.
 *
 *   const ctl = startCore({ G, T, warnings, sim, hooks, hud, V, api })   // ctl.tool(i), ctl.speed() для кнопок экрана
 *
 * Вид V (genre-builder.js для 3D, genre-builder-view2d.js для 2D):
 *   canvas                      элемент для мыши и пальцев
 *   pick(clientX, clientY)      { x, z } клетка дробно, { wx, wz } мир; null вне земли
 *   cam: zoom (дальность: больше дальше), zoomBy(k), pinch?(дальность), drag(dx, dz) мира, center(), follow(x, z)
 *   tool(i) выбран инструмент (сетка ярче), setGhost(g, снос, время), sync(dt, время), draw(), reset()
 *   feel(e, x) картинка отклика на событие e (x: подписи и числа ядра); pause?(on) пауза меню
 *
 * Управление по образцу Kenney Starter Kit City Builder (MIT, (c) 2025 Kenney; текст лицензии в genre-builder.js):
 * щелчок ставит постройку в клетку под курсором, правая кнопка или R поворачивает на 90 градусов, X или Delete
 * сносит, Q и E листают постройки, колесо меняет масштаб, F возвращает камеру к центру.
 */
import { makeBot, apply } from './genre-builder-bot.js'

const STRIKE_SOUND = { meteor: 'explode', storm: 'cannon', fire: 'explode', quake: 'debris', flood: 'splash' }

export function startCore({ G, T, warnings, sim, hooks, hud, V, api }) {
  const SND = G.sound, X = T.texts
  const menu = hud.menu
  const ui = { tool: -1, rot: 0, cx: 0, cz: 0, show: false, keys: false }
  if (SND.preload && Object.keys(T.sounds).length) SND.preload(Object.values(T.sounds))
  const file = (k, o) => { if (!T.sounds[k] || !SND.playFile) return false; SND.playFile(T.sounds[k], { event: k, ...o }); return true }
  const sound = (k, name, o) => { if (!file(k, o)) SND.play(name, o) }

  // ---------- действия игрока ----------
  const defOf = () => (ui.tool >= 0 ? menu[ui.tool] : null)
  function select(i) {
    ui.tool = i >= -2 && i < menu.length ? i : -1
    V.tool(ui.tool)
    SND.play('tap', { vol: 0.5 })
  }
  function speed() { sim.setSpeed(sim.S.speed >= 4 ? 1 : sim.S.speed * 2); SND.play('click') }
  function rotate() { ui.rot = (ui.rot + 1) % 4; SND.play('swing', { vol: 0.4 }) }
  const why = (r) => (r.startsWith('money:') ? X.noMoney.replace('{r}', (T.res.find((x) => x.id === r.slice(6)) || {}).icon || '') : r === 'locked' ? X.locked.replace('{n}', (defOf() || {}).unlock || 0) : X[r] || X.blocked)
  // Действие в клетке курсора: постройка, снос, починка или подсказка о постройке.
  function act() {
    const b = sim.at(ui.cx, ui.cz)
    if (ui.tool === -2) { if (b) sim.demolish(ui.cx, ui.cz); return }
    if (b && b.dmg) { sim.repair(ui.cx, ui.cz); return }
    const d = defOf()
    if (d) { sim.place(d.id, ui.cx, ui.cz, ui.rot); return }
    if (b && b.def.role !== 'road') hud.toast(b.def.name + (b.flags & 1 ? ': ' + X.noRoad : b.flags & 8 ? ': ' + X.noStaff : ''))
  }
  // Курсор: угол постройки под точкой (крупная постройка встаёт серединой под палец).
  function cursorAt(p) {
    if (!p) return false
    const s = (defOf() || { size: 1 }).size, x = Math.floor(p.x - (s - 1) / 2), z = Math.floor(p.z - (s - 1) / 2)
    const moved = x !== ui.cx || z !== ui.cz
    ui.cx = Math.max(0, Math.min(sim.map.W - s, x)); ui.cz = Math.max(0, Math.min(sim.map.H - s, z))
    return moved
  }

  // ---------- ввод: клавиши ----------
  const bind = { build: ['Space', 'Enter', 'NumpadEnter'], rotate: 'KeyR', demolish: ['KeyX', 'Delete'], speed: 'KeyT', center: 'KeyF', next: 'KeyE', prev: 'KeyQ', none: ['Digit0', 'Backquote'] }
  for (let i = 1; i <= 9; i++) bind['b' + i] = 'Digit' + i
  G.input.bind(bind)
  const rep = { left: 0, right: 0, up: 0, down: 0 }
  function keys(dt) {
    const I = G.input
    for (let i = 1; i <= 9; i++) if (I.pressed('b' + i)) select(i - 1 === ui.tool ? -1 : i - 1)
    if (I.pressed('none')) select(-1)
    if (I.pressed('next')) select((ui.tool + 1 + menu.length) % menu.length)
    if (I.pressed('prev')) select((ui.tool - 1 + menu.length) % menu.length)
    if (I.pressed('rotate')) rotate()
    if (I.pressed('speed')) speed()
    if (I.pressed('center')) V.cam.center()
    // Курсор стрелками на клетку: нажатие шаг, зажатая клавиша повторяет.
    for (const [a, dx, dz] of [['left', -1, 0], ['right', 1, 0], ['up', 0, -1], ['down', 0, 1]]) {
      let step = I.pressed(a)
      if (I.down(a)) { rep[a] += dt; if (rep[a] > 0.35) { rep[a] -= 0.09; step = true } } else rep[a] = 0
      if (!step) continue
      const s = (defOf() || { size: 1 }).size
      ui.cx = Math.max(0, Math.min(sim.map.W - s, ui.cx + dx)); ui.cz = Math.max(0, Math.min(sim.map.H - s, ui.cz + dz))
      ui.keys = ui.show = true
      V.cam.follow(ui.cx + s / 2, ui.cz + s / 2)
    }
    if (I.pressed('build')) { ui.show = true; act() }
    if (I.pressed('demolish')) { const t = ui.tool; ui.tool = -2; act(); ui.tool = t }
  }

  // ---------- ввод: мышь и пальцы ----------
  const cv = V.canvas, ptrs = new Map()
  let gest = null
  const playing = () => flow && flow.state === 'play' && !ended
  const two = () => { const [a, b] = [...ptrs.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }
  const paints = () => ui.tool === -2 || (defOf() && defOf().role === 'road')
  cv.addEventListener('contextmenu', (e) => e.preventDefault())
  cv.addEventListener('pointerdown', (e) => {
    if (!playing()) return
    try { cv.setPointerCapture(e.pointerId) } catch (_) {}
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY })
    if (e.pointerType === 'mouse' && e.button === 2) { rotate(); return }
    if (ptrs.size === 2) { const t = two(); gest = { kind: 'pinch', d0: t.d, z0: V.cam.zoom, grab: V.pick(t.x, t.y) }; return }
    if (ptrs.size > 2) return
    const p = V.pick(e.clientX, e.clientY)
    ui.keys = false
    gest = { kind: e.button === 1 ? 'pan' : paints() ? 'paint' : 'tap', id: e.pointerId, grab: p }
    if (gest.kind === 'paint' && p) { cursorAt(p); ui.show = true; act() }
  })
  cv.addEventListener('pointermove', (e) => {
    const q = ptrs.get(e.pointerId)
    if (q) { q.x = e.clientX; q.y = e.clientY }
    if (!playing()) return
    if (!q && e.pointerType === 'mouse') { if (cursorAt(V.pick(e.clientX, e.clientY))) ui.keys = false; ui.show = true; return }
    if (!gest) return
    if (gest.kind === 'pinch' && ptrs.size >= 2) {
      const t = two(), want = (gest.z0 * gest.d0) / Math.max(20, t.d)
      if (V.cam.pinch) V.cam.pinch(want)
      else V.cam.zoomBy(Math.max(0.2, Math.min(5, want / V.cam.zoom)))
      const p = V.pick(t.x, t.y)
      if (p && gest.grab) V.cam.drag(gest.grab.wx - p.wx, gest.grab.wz - p.wz)
      return
    }
    if (gest.id !== e.pointerId) return
    if (gest.kind === 'tap' && Math.hypot(q.x - q.x0, q.y - q.y0) > 9) gest.kind = 'pan'
    const p = V.pick(e.clientX, e.clientY)
    if (gest.kind === 'pan' && p && gest.grab) V.cam.drag(gest.grab.wx - p.wx, gest.grab.wz - p.wz)
    if (gest.kind === 'paint' && cursorAt(p)) act()
    if (e.pointerType === 'mouse' && gest.kind !== 'pan') cursorAt(p)
  })
  const up = (e) => {
    const q = ptrs.get(e.pointerId)
    ptrs.delete(e.pointerId)
    if (!q || !gest || !playing()) { if (!ptrs.size) gest = null; return }
    if (gest.kind === 'tap' && gest.id === e.pointerId) { cursorAt(V.pick(e.clientX, e.clientY)); ui.show = true; act() }
    if (gest.kind === 'pinch' && ptrs.size === 1) { gest = null; return }
    if (!ptrs.size) gest = null
  }
  cv.addEventListener('pointerup', up)
  cv.addEventListener('pointercancel', up)
  cv.addEventListener('wheel', (e) => { if (playing() && e.deltaY) { e.preventDefault(); V.cam.zoomBy(e.deltaY > 0 ? 1.15 : 1 / 1.15) } }, { passive: false })
  const pad = G.touch({ joystick: false, look: false, buttons: [{ action: 'rotate', label: '⟳', size: 60, at: { right: 14, bottom: 104 } }, { action: 'speed', label: '⏩', size: 52, at: { right: 84, bottom: 104 } }] })

  // ---------- отклик: каждое событие видно, слышно и ощутимо (картинка у вида) ----------
  const icon = (id) => (T.res.find((r) => r.id === id) || {}).icon || ''
  let ended = false, best = G.store.get('best', 0), clock = 0, textBudget = 0, coinAt = -9, growAt = -9
  const results = api.results || []
  let endTimer = 0
  const later = (fn, ms) => { clearTimeout(endTimer); endTimer = setTimeout(fn, ms) }
  // Звук и надписи экрана здесь, картинка у вида (V.feel); x: что посчитало ядро (текст, число, дом).
  function feel(e) {
    const x = {}
    switch (e.type) {
      case 'placed': sound('build', e.b.def.role === 'road' ? 'step_stone' : 'hit_wood', { vol: 0.6 }); break
      case 'built': if (e.b.def.role !== 'road') sound('done', 'pop', { vol: 0.7 }); break
      case 'income': {
        if (textBudget < 1) return
        textBudget--
        x.text = Object.entries(e.gains).map(([k, v]) => '+' + v + ' ' + icon(k)).join(' ')
        x.money = !!e.gains[T.money]
        if (clock - coinAt > 0.35) { coinAt = clock; sound('income', 'coin', { vol: 0.25 }) }
        break
      }
      case 'grow': {
        if (clock - growAt <= 0.8) return
        growAt = clock
        const hs = sim.S.b.filter((b) => b.def.pop && b.active)
        if (!hs.length) return
        x.b = hs[Math.floor(Math.random() * hs.length)]; x.text = '+1 👥'
        break
      }
      case 'deny': hud.toast(why(e.why)); sound('deny', 'deny', { vol: 0.6 }); return
      case 'demolished': sound('demolish', 'debris', { vol: 0.7 }); break
      case 'repaired': if (!e.auto) { x.text = X.repair; SND.play('heal') } break
      case 'unlock': hud.banner(X.unlocked.replace('{name}', e.def.name), '', false, 2.2); SND.play('levelup'); return
      case 'day': if (e.n >= sim.S.days - 1) hud.banner(X.day.replace('{n}', e.n) + ' ' + X.of.replace('{m}', sim.S.days), '', true, 1.8); else SND.play('tap', { vol: 0.4 }); return
      case 'order': hud.banner(X.order, e.order.text || '', false, 2.6); sound('event', 'open'); return
      case 'orderDone': hud.banner(X.orderDone, Object.entries(e.order.reward).map(([k, v]) => '+' + v + ' ' + icon(k)).join(' '), false, 2.4); x.n = e.order.reward[T.money] || 1; x.text = '📦 ✓'; SND.play('fanfare'); break
      case 'orderFail': hud.banner(X.orderFail, '', true, 2); SND.play('loss'); return
      case 'influx':
        hud.banner(e.text, e.moved < e.n ? X.influxLost.replace('{n}', e.n - e.moved) : '+' + e.moved + ' 👥', e.moved < e.n, 2.6)
        sound('event', 'gain')
        if (!e.moved) return
        x.n = e.moved; x.text = '+' + e.moved + ' 👥'
        break
      case 'raid': hud.banner(e.text, T.foe.name, true, 2.6); sound('raid', 'boss'); SND.music.intensity(1, 2); return
      case 'disaster': hud.banner(e.text, '', true, 2.6); sound('raid', 'boss'); SND.music.intensity(1, 2); return
      case 'warn': SND.play('click', { vol: 0.8 }); break
      case 'strike': sound('hit', STRIKE_SOUND[e.s.kind] || 'explode'); break
      case 'shield': x.text = '🛡 ' + X.shield; SND.play('magic'); break
      case 'damaged': x.text = '🔥 ' + X.damaged; SND.play('debris'); break
      case 'shot': x.sound = !file('hit'); break
      case 'foeDown': case 'foeHit': break
      case 'calm': hud.banner(X.calm, '', false, 2); SND.music.intensity(0.4, 3); SND.play('fanfare', { vol: 0.5 }); return
      case 'goal': { const k = e.key; hud.banner(X.goalDone, k === 'pop' ? '👥' : icon(k) || (sim.byId[k] || {}).name || k, false, 2.2); SND.play('levelup'); break }
      case 'won': later(() => finish(true), 1600); break
      case 'lost': later(() => finish(false), 900); return
      default: return
    }
    V.feel(e, x)
  }
  function finish(won) {
    if (ended) return
    ended = true
    const S = sim.S
    results.push({ won, day: S.day, pop: S.pop, money: Math.floor(S.res[T.money]), score: S.score })
    const score = won ? S.score : S.pop
    if (won && score > best) { best = score; G.store.set('best', best) }
    hud.show(false); ui.show = false
    file(won ? 'win' : 'lose')
    const line = '👥 ' + S.pop + ' · ' + X.day.replace('{n}', Math.min(S.day, S.days)) + ' ' + X.of.replace('{m}', S.days)
    if (won) flow.win({ title: X.win, subtitle: line, score, best, sound: !T.sounds.win })
    else flow.over({ title: X.lose, subtitle: line, score, best, sound: !T.sounds.lose })
  }

  // ---------- цикл и меню ----------
  function update(dt) {
    if (ended) return
    keys(dt)
    if (pad && pad.set) pad.set('speed', { label: '×' + sim.S.speed })
    textBudget = Math.min(3, textBudget + dt * 3)
    // Шаг своего кода тот же, что у игры (секунды игры с её ускорением), только пока игра идёт.
    const step = sim.S.won || sim.S.lost ? 0 : Math.max(0, Math.min(1, dt)) * sim.S.speed
    const evs = sim.step(dt)
    for (const e of evs) { try { feel(e) } catch (err) { console.warn('[builder] ' + e.type, err) } }
    hooks.feed(evs)
    hooks.tick(step)
    hud.sync(dt, sim, ui)
  }
  function render(dt) {
    clock += dt
    const d = defOf()
    const g = ui.show && d && !ended ? { def: d, x: ui.cx, z: ui.cz, rot: ui.rot, ok: !sim.check(d.id, ui.cx, ui.cz) } : null
    V.setGhost(g, ui.show && ui.tool === -2 && sim.at(ui.cx, ui.cz) ? { x: ui.cx, z: ui.cz } : null, clock)
    V.sync(dt, clock)
    V.draw()
  }
  const hallOf = () => sim.S.b.find((b) => b.def.role === 'hall')
  function start() {
    clearTimeout(endTimer)
    ended = false
    G.time.reset()
    sim.reset(1 + Math.floor(Math.random() * 1e6))
    V.reset()
    const h = hallOf()
    ui.tool = -1; ui.rot = 0; ui.cx = h.x; ui.cz = h.z + h.def.size; ui.show = false
    select(-1)
    hud.show(true)
    SND.music.intensity(0.4, 1)
    hooks.start()
  }
  function focus(name) {
    let tt = 0
    const ai = makeBot(T, 1)
    if (!sim.focus(name, (s, sm) => { tt += 0.3; apply(sm, ai.decide(s, tt)) })) return
    clearTimeout(endTimer)
    ended = false
    V.reset(); hud.show(true)
    hooks.start() // новая игра с точки проверки: свой код узнаёт её, как обычный старт
  }
  const loop = G.loop(update, render)
  const flow = G.flow({
    title: T.title, subtitle: T.subtitle || X.intro, controls: G.isTouch ? X.touch : X.keys, lang: T.lang, loop, music: T.music, orientation: false, start,
    menu: () => { clearTimeout(endTimer); hud.show(false); ended = true },
    pause: () => { hooks.pause(true); if (V.pause) V.pause(true) },
    resume: () => { hooks.pause(false); if (V.pause) V.pause(false) },
    // Главное меню: в 3D камера облетает поле (api.L), в 2D холст плывёт.
    mainMenu: G.title ? G.title.of(T.menu, { scene: T.view === '3d' ? G.title.orbit(() => api.L) : undefined }) : undefined,
  })

  // ---------- проверка ботом: те же клавиши, что у игрока ----------
  G.test.state(() => Object.assign(sim.snapshot(), { view: T.view, cursor: [ui.cx, ui.cz], tool: ui.tool, menu: menu.map((d) => d.id), warnings: warnings.slice(0, 4) }))
  for (const n of sim.focusNames) G.test.focus(n, () => focus(n))
  G.test.autoplay(async (bot) => {
    const ai = makeBot(T, bot.skill == null ? 1 : bot.skill), t0 = performance.now()
    for (let s = bot.state(); s && !s.won && !s.lost; s = bot.state()) {
      const a = ai.decide(s, (performance.now() - t0) / 1000)
      if (a.act === 'speed') await bot.press('speed', 60)
      if (a.act === 'place' || a.act === 'repair') {
        const want = a.act === 'repair' ? s.tool === -2 ? -1 : s.tool : menu.findIndex((d) => d.id === a.id)
        if (want !== s.tool) {
          if (want >= 0 && want < 9) await bot.press('b' + (want + 1), 60)
          else if (want === -1) await bot.press('none', 60)
          else for (let k = 0; k < menu.length && bot.state().tool !== want; k++) await bot.press('next', 60)
        }
        let st = bot.state()
        for (let k = 0; k < 80 && st && (st.cursor[0] !== a.x || st.cursor[1] !== a.z); k++) {
          const dx = a.x - st.cursor[0], dz = a.z - st.cursor[1]
          await bot.press(Math.abs(dx) >= Math.abs(dz) ? (dx > 0 ? 'right' : 'left') : (dz > 0 ? 'down' : 'up'), 40)
          await bot.wait(15)
          st = bot.state()
        }
        await bot.press('build', 60)
      }
      await bot.wait(60)
    }
    const end = bot.state()
    return end && end.won ? 'win' : 'lose'
  })

  Object.assign(api, { hud, flow, loop, results, focus, ui, pad })
  // Кнопки экрана (меню построек, скорость): тот же выбор, что у клавиш.
  return { tool: (i) => select(i === ui.tool ? -1 : i), speed }
}
