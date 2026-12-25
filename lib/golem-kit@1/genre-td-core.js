/*
 * genre-td-core.js: общий ход движка «защита башнями» для обоих видов (3D look3d и 2D canvas): ввод (мышь, клавиши,
 * пальцы), кольца выбора башни, отклик звуком и надписями, цикл, меню Golem.flow, музыка, Golem.test.state,
 * точки проверки и встроенный Golem.test.autoplay (бот жмёт те же клавиши, что игрок).
 *
 *   startCore({ G, T, warnings, sim, hooks, hud, V, api })
 *
 * Вид V: canvas, pick(cx, cy) -> { x, y } клетки дробно, screenOf(x, y) -> { x, y } точки окна, cam: zoomAt(k, cx, cy),
 * panPx(dx, dy), center(); select({ x, y, range, ok } | null), feel(e), sync(dt, t), draw(), reset(), shake(t).
 * ПК: щелчок по клетке у дороги — кольцо башен, по башне — улучшить, продать, цель; колесо — масштаб,
 * перетаскивание — обзор; клавиши: стрелки курсор, 1-7 башня, U улучшить, X продать, G цель, Пробел волна, T скорость.
 */
import { TOWERS, TARGETS, towerStats } from './genre-td-data.js'
import { PLOT } from './genre-td-map.js'
import { makeBot } from './genre-td-bot.js'
import { fill } from './genre-td-theme.js'

const SHOT_SOUND = { old: { bullet: 'bow', beam: 'bow' }, now: { bullet: 'rifle', beam: 'musket' }, future: { bullet: 'laser', beam: 'laser' } }

export function startCore({ G, T, warnings, sim, hooks, hud, V, api }) {
  const SND = G.sound, X = T.texts, M = sim.M
  const ui = { cx: M.base[0] - 1, cy: M.base[1], ring: null, hover: null }
  if (SND.preload && Object.keys(T.sounds).length) SND.preload(Object.values(T.sounds))
  const file = (k, o) => { if (!T.sounds[k] || !SND.playFile) return false; SND.playFile(T.sounds[k], { event: k, ...o }); return true }
  const sound = (k, name, o) => { if (!file(k, o)) SND.play(name, o) }

  // ---------- действия игрока ----------
  const towerAtCur = () => sim.towerAt(ui.cx, ui.cy)
  function openAt(x, y) {
    ui.cx = x; ui.cy = y
    const t = sim.towerAt(x, y), pt = V.screenOf(x + 0.5, y + 0.5)
    if (t) { ui.ring = { kind: 'tower', uid: t.uid, x, y }; hud.openTower(snapTower(t.uid), pt); SND.play('tap', { vol: 0.5 }) }
    else if (sim.cellOf(x, y) === PLOT) { ui.ring = { kind: 'build', x, y, gold: sim.S.gold }; hud.openBuild(pt, sim.S.gold); SND.play('tap', { vol: 0.5 }) }
    else { closeRing(); if (x >= 0 && y >= 0 && x < M.W && y < M.H) { hud.toast(X.cantBuild); SND.play('deny', { vol: 0.4 }) } }
    paintSel()
  }
  function closeRing() { ui.ring = null; ui.hover = null; hud.close(); paintSel() }
  const snapTower = (uid) => sim.snapshot().towers.find((t) => t.uid === uid)
  function build(kind) {
    const r = ui.ring && ui.ring.kind === 'build' ? ui.ring : { x: ui.cx, y: ui.cy }
    const t = sim.build(kind, r.x, r.y)
    if (t) closeRing()
  }
  function upgrade() { const t = ui.ring && ui.ring.kind === 'tower' ? sim.byUid(ui.ring.uid) : towerAtCur(); if (t && sim.upgrade(t.uid)) { if (ui.ring) hud.openTower(snapTower(t.uid), V.screenOf(t.cx, t.cy)) } }
  function sell() { const t = ui.ring && ui.ring.kind === 'tower' ? sim.byUid(ui.ring.uid) : towerAtCur(); if (t) { sim.sell(t.uid); closeRing() } }
  function retarget() {
    const t = ui.ring && ui.ring.kind === 'tower' ? sim.byUid(ui.ring.uid) : towerAtCur()
    if (!t || t.kind === 'support') return
    sim.target(t.uid, TARGETS[(TARGETS.indexOf(t.mode) + 1) % TARGETS.length])
    SND.play('click')
    if (ui.ring) hud.openTower(snapTower(t.uid), V.screenOf(t.cx, t.cy))
    hud.toast(X.target + ': ' + X[t.mode])
  }
  function early() { if (sim.callWave() >= 0) SND.play('click') }
  function speed() { sim.setSpeed(sim.S.speed >= 2 ? 1 : 2); SND.play('click') }
  // Выделение на карте: клетка курсора или кольца и дальность (башни или выбираемой в кольце).
  function paintSel() {
    const r = ui.ring
    if (r) {
      const t = r.kind === 'tower' ? sim.byUid(r.uid) : null
      let range = 0
      if (t) range = towerStats(t.kind, ui.hover === '+' ? Math.min(3, t.lv + 1) : t.lv).range
      else if (ui.hover && TOWERS[ui.hover]) range = towerStats(ui.hover, 1).range
      V.select({ x: r.x, y: r.y, range, ok: true })
    } else if (ui.show) V.select({ x: ui.cx, y: ui.cy, range: 0, ok: sim.cellOf(ui.cx, ui.cy) === PLOT || !!towerAtCur() })
    else V.select(null)
  }
  Object.assign(hud.cb || {}, {})
  const cb = { build, upgrade, sell, target: retarget, close: closeRing, early, speed, hover: (k) => { ui.hover = k; paintSel() } }

  // ---------- клавиши ----------
  const bind = { wave: ['Space', 'KeyN'], speed: 'KeyT', up: 'KeyU', sell: ['KeyX', 'Delete'], target: 'KeyG', center: 'KeyF', open: ['Enter', 'NumpadEnter'] }
  for (let i = 1; i <= 7; i++) bind['b' + i] = 'Digit' + i
  G.input.bind(bind)
  const rep = { left: 0, right: 0, up: 0, down: 0 }
  function keys(dt) {
    const I = G.input
    for (let i = 1; i <= 7; i++) if (I.pressed('b' + i) && T.towers[i - 1]) { ui.ring = null; hud.close(); const t = sim.build(T.towers[i - 1].id, ui.cx, ui.cy); ui.show = true; if (t) paintSel() }
    if (I.pressed('wave')) early()
    if (I.pressed('speed')) speed()
    if (I.pressed('up')) upgrade()
    if (I.pressed('sell')) sell()
    if (I.pressed('target')) retarget()
    if (I.pressed('center')) V.cam.center()
    if (I.pressed('open')) { if (ui.ring) closeRing(); else openAt(ui.cx, ui.cy) }
    // Курсор стрелками (в портрете 2D карта повёрнута: стрелки идут по экрану).
    for (const [a, dx, dy] of [['left', -1, 0], ['right', 1, 0], ['up', 0, -1], ['down', 0, 1]]) {
      let step = I.pressed(a)
      if (I.down(a)) { rep[a] += dt; if (rep[a] > 0.35) { rep[a] -= 0.08; step = true } } else rep[a] = 0
      if (!step) continue
      const [mx, my] = V.rot ? [dy, -dx] : [dx, dy]
      ui.cx = Math.max(0, Math.min(M.W - 1, ui.cx + mx)); ui.cy = Math.max(0, Math.min(M.H - 1, ui.cy + my))
      ui.show = true
      if (ui.ring) closeRing(); else paintSel()
    }
  }

  // ---------- мышь и пальцы ----------
  const cv = V.canvas, ptrs = new Map()
  let gest = null
  const playing = () => flow && flow.state === 'play' && !ended
  const two = () => { const [a, b] = [...ptrs.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }
  cv.addEventListener('contextmenu', (e) => e.preventDefault())
  cv.addEventListener('pointerdown', (e) => {
    if (!playing()) return
    try { cv.setPointerCapture(e.pointerId) } catch (_) {}
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY })
    if (ptrs.size === 2) { const t = two(); gest = { kind: 'pinch', d: t.d, x: t.x, y: t.y }; return }
    if (ptrs.size > 2) return
    gest = { kind: e.button === 1 || e.button === 2 ? 'pan' : 'tap', id: e.pointerId, x: e.clientX, y: e.clientY }
  })
  cv.addEventListener('pointermove', (e) => {
    const q = ptrs.get(e.pointerId)
    if (q) { q.x = e.clientX; q.y = e.clientY }
    if (!playing()) return
    if (!q && e.pointerType === 'mouse') {
      const p = V.pick(e.clientX, e.clientY), x = Math.floor(p.x), y = Math.floor(p.y)
      if (!ui.ring && (x !== ui.cx || y !== ui.cy || !ui.show) && x >= 0 && y >= 0 && x < M.W && y < M.H) { ui.cx = x; ui.cy = y; ui.show = true; paintSel() }
      return
    }
    if (!gest) return
    if (gest.kind === 'pinch' && ptrs.size >= 2) {
      const t = two()
      V.cam.zoomAt(t.d / Math.max(20, gest.d), t.x, t.y)
      V.cam.panPx(t.x - gest.x, t.y - gest.y)
      Object.assign(gest, { d: t.d, x: t.x, y: t.y })
      return
    }
    if (gest.id !== e.pointerId) return
    if (gest.kind === 'tap' && Math.hypot(q.x - q.x0, q.y - q.y0) > 9) { gest.kind = 'pan'; if (ui.ring) closeRing() }
    if (gest.kind === 'pan') { V.cam.panPx(e.clientX - gest.x, e.clientY - gest.y); gest.x = e.clientX; gest.y = e.clientY }
  })
  const up = (e) => {
    const q = ptrs.get(e.pointerId)
    ptrs.delete(e.pointerId)
    if (!q || !gest || !playing()) { if (!ptrs.size) gest = null; return }
    if (gest.kind === 'tap' && gest.id === e.pointerId) {
      const p = V.pick(e.clientX, e.clientY), x = Math.floor(p.x), y = Math.floor(p.y)
      if (ui.ring && ui.ring.x === x && ui.ring.y === y) closeRing()
      else openAt(x, y)
    }
    if (!ptrs.size) gest = null
  }
  cv.addEventListener('pointerup', up)
  cv.addEventListener('pointercancel', up)
  cv.addEventListener('wheel', (e) => { if (playing() && e.deltaY) { e.preventDefault(); V.cam.zoomAt(e.deltaY > 0 ? 1 / 1.15 : 1.15, e.clientX, e.clientY) } }, { passive: false })

  // ---------- отклик: звук и надписи (картинка у вида) ----------
  let ended = false, clock = 0, best = G.store.get('tdBest', 0)
  const last = {}
  // Звуки боя не чаще своего промежутка и не больше 8 в секунду на всех (синтез звука тоже стоит кадров).
  let sfxT = 0, sfxN = 0
  const often = (k, gap) => {
    if (clock - (last[k] || -9) < gap) return false
    if (clock - sfxT > 1) { sfxT = clock; sfxN = 0 }
    if (++sfxN > 8) return false
    last[k] = clock
    return true
  }
  const results = api.results || []
  let endTimer = 0
  function feel(e) {
    switch (e.type) {
      case 'build': sound('build', T.era === 'old' ? 'hit_wood' : 'hit_metal', { vol: 0.7 }); break
      case 'upgrade': sound('upgrade', 'levelup', { vol: 0.6 }); break
      case 'sell': sound('sell', 'coin', { vol: 0.6 }); break
      case 'deny': hud.toast(X[e.why] || X.cantBuild); sound('deny', 'deny', { vol: 0.5 }); break
      case 'shot': {
        const k = e.kind
        if (k === 'shell') { if (often('shell', 0.12)) sound('cannon', 'cannon', { vol: 0.35 }) }
        else if (k === 'arc') { if (often('arc', 0.1)) sound('zap', 'laser', { vol: 0.25 }) }
        else if (k === 'ice') { if (often('ice', 0.15)) sound('frost', 'magic', { vol: 0.25 }) }
        else if (k === 'glob') { if (often('glob', 0.15)) SND.play('splash', { vol: 0.2 }) }
        else if (often('shot', 0.12)) sound('shot', (SHOT_SOUND[T.era] || SHOT_SOUND.now)[k] || 'pistol', { vol: k === 'beam' ? 0.35 : 0.18 })
        break
      }
      case 'land': if (e.s.kind === 'shell' && often('boom', 0.12)) SND.play('explode', { vol: 0.25 }); break
      case 'kill': if (often('kill', 0.1)) sound('kill', 'hit_flesh', { vol: 0.3 }); if (often('coin', 0.3)) SND.play('coin', { vol: 0.15 }); break
      case 'leak': hud.banner(X.leak, '❤ ' + e.lives, true, 1.2); sound('leak', 'hurt', { vol: 0.7 }); V.shake(0.25); break
      case 'wave': hud.banner(e.boss ? '👑 ' + fill(X.waveOf, { n: e.n }) : fill(X.waveOf, { n: e.n }), '', false, 1.6); sound('wave', 'horn', { vol: 0.5 }); SND.music.intensity(e.boss ? 1 : Math.min(0.9, 0.45 + e.n / Math.max(10, T.waves) * 0.5), 2); break
      case 'boss': hud.banner(fill(X.boss, { name: e.e.def.name }), '', true, 2.2); sound('boss', 'boss'); break
      case 'bossDown': hud.banner(X.bossDown, '', false, 1.8); SND.play('fanfare', { vol: 0.6 }); break
      case 'cleared': if (!sim.S.won) { hud.toast(fill(X.cleared, { g: e.gold })); SND.play('gain', { vol: 0.5 }) } break
      case 'early': SND.play('coin', { vol: 0.5 }); break
      case 'won': clearTimeout(endTimer); endTimer = setTimeout(() => finish(true), 1500); break
      case 'lost': clearTimeout(endTimer); endTimer = setTimeout(() => finish(false), 900); break
    }
  }
  function finish(won) {
    if (ended) return
    ended = true
    const S = sim.S
    results.push({ won, wave: S.wave, stars: S.stars, lives: S.lives, score: S.score })
    const score = S.endless ? S.wave : S.score
    if (score > best) { best = score; G.store.set('tdBest', best) }
    hud.show(false); closeRing()
    file(won ? 'win' : 'lose')
    const stars = won ? '★'.repeat(S.stars) + '☆'.repeat(3 - S.stars) + (S.stars === 3 ? ' ' + X.perfect : '') : ''
    const line = S.endless ? fill(X.reached, { n: Math.max(0, S.wave - 1) }) + ' · ' + fill(X.best, { n: best }) : stars + (stars ? ' · ' : '') + fill(X.wave, { n: S.wave, m: S.N }) + ' · ❤ ' + S.lives
    if (won) flow.win({ title: X.win, subtitle: line, score, best, sound: !T.sounds.win })
    else flow.over({ title: X.lose, subtitle: line, score, best, sound: !T.sounds.lose })
  }

  // ---------- цикл и меню ----------
  let hudT = 0, ringGold = -1
  function update(dt) {
    if (ended) return
    keys(dt)
    const evs = sim.step(dt)
    for (const e of evs) { try { feel(e); V.feel(e) } catch (err) { console.warn('[td] ' + e.type, err) } }
    hooks.feed(evs)
    hooks.tick(sim.S.won || sim.S.lost ? 0 : Math.min(0.1, dt) * sim.S.speed)
    hudT -= dt
    if (hudT <= 0) {
      hudT = 0.15
      hud.sync(sim.snapshot())
      // Открытое кольцо: цены доступны по новому золоту.
      if (ui.ring && sim.S.gold !== ringGold) { ringGold = sim.S.gold; if (ui.ring.kind === 'build') hud.openBuild(V.screenOf(ui.ring.x + 0.5, ui.ring.y + 0.5), sim.S.gold); else { const t = snapTower(ui.ring.uid); if (t) hud.openTower(t, V.screenOf(ui.ring.x + 0.5, ui.ring.y + 0.5)); else closeRing() } }
    }
  }
  function render(dt) {
    clock += dt
    V.sync(dt, clock)
    V.draw()
  }
  function start() {
    clearTimeout(endTimer)
    ended = false
    G.time.reset()
    sim.reset(1 + Math.floor(Math.random() * 1e6))
    V.reset()
    closeRing()
    ui.show = false
    hud.show(true)
    hud.sync(sim.snapshot())
    SND.music.intensity(0.4, 1)
    hooks.start()
  }
  function focus(name) {
    const ai = makeBot(T, M, 1)
    if (!sim.focus(name, (s, sm) => { const a = ai.decide(s); if (a.act === 'build') sm.build(a.kind, a.x, a.y); else if (a.act === 'upgrade') sm.upgrade(a.uid); else if (a.act === 'wave') sm.callWave() })) return
    clearTimeout(endTimer)
    ended = false
    V.reset(); hud.show(true); hud.sync(sim.snapshot())
    hooks.start()
  }
  const loop = G.loop(update, render)
  const flow = G.flow({
    title: T.title, subtitle: T.texts.intro, controls: G.isTouch ? X.touch : X.keys, lang: T.lang, loop, music: T.music, orientation: false, start,
    menu: () => { clearTimeout(endTimer); hud.show(false); ended = true },
    pause: () => { hooks.pause(true); closeRing() },
    resume: () => { hooks.pause(false) },
    // Главное меню: в 3D камера облетает поле (api.L), в 2D холст плывёт.
    mainMenu: G.title ? G.title.of(T.menu, { scene: T.view === '3d' ? G.title.orbit(() => api.L) : undefined }) : undefined,
  })

  // ---------- бот проверки: те же клавиши, что у игрока ----------
  G.test.state(() => Object.assign(sim.snapshot(), { view: T.view, camera: T.camera, cursor: [ui.cx, ui.cy], ring: ui.ring ? ui.ring.kind : null, towersMenu: T.towers.map((t) => t.id), warnings: warnings.slice(0, 4) }))
  for (const n of sim.focusNames) G.test.focus(n, () => focus(n))
  G.test.autoplay(async (bot) => {
    const ai = makeBot(T, M, bot.skill == null ? 1 : bot.skill)
    const goto = async (x, y) => {
      for (let k = 0; k < 60; k++) {
        const s = bot.state()
        if (!s || (s.cursor[0] === x && s.cursor[1] === y)) return
        const dx = x - s.cursor[0], dy = y - s.cursor[1]
        // Клавиши по экрану: в повёрнутой карте (2D, портрет) стрелки поворачиваются так же.
        let key = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up')
        if (V.rot) key = { right: 'down', left: 'up', down: 'left', up: 'right' }[key]
        await bot.press(key, 30)
        await bot.wait(10)
      }
    }
    for (let s = bot.state(); s && !s.won && !s.lost; s = bot.state()) {
      const a = ai.decide(s)
      if (a.act === 'speed') await bot.press('speed', 60)
      else if (a.act === 'wave') await bot.press('wave', 60)
      else if (a.act === 'build') { await goto(a.x, a.y); await bot.press('b' + (T.towers.findIndex((t) => t.id === a.kind) + 1), 60) }
      else if (a.act === 'upgrade') { await goto(a.x, a.y); await bot.press('up', 60) }
      await bot.wait(a.act === 'wait' ? 250 : 60)
    }
    const end = bot.state()
    return end && end.won ? 'win' : 'lose'
  })

  Object.assign(api, { hud, flow, loop, results, focus, ui })
  return cb
}
