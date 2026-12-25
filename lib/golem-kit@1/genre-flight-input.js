/*
 * genre-flight-input.js: управление движка полётов. Самолёт (как «мышиный» режим в больших авиасимах): мышь
 * задаёт направление (кружок; по вертикали прямо: вниз = нос вниз, T.invert: true делает как ручку), машина сама доворачивает креном и ручкой; клавиши перебивают свою ось: W/S тяга,
 * A/D крен, Q/E руль. Вертолёт: мышь задаёт курс и прицел пулемёта, W/S вперёд и назад, A/D вбок, E/Q вверх и
 * вниз, Shift быстрее. Общие: ЛКМ или пробел пушка, ПКМ или R ракета, F ловушки, B бомба (у вертолёта НУРС),
 * C кабина, V обзор (пока держишь), G шасси, колесо: камера ближе и дальше (1..2,5).
 * Телефон: джойстик слева (самолёт: нос и крен, вверх = нос вверх; вертолёт: ход), перетаскивание справа: курс,
 * ползунок тяги у правого края (у самолёта), кнопки огонь, ракета, ловушки, форсаж (вертолёт: вверх и вниз).
 *
 *   const I = makeFlightInput(G, T, L, sim)
 *   I.read(inp, playing)  // заполняет inp для sim.step; I.rig: { yaw, pitch, far, free, fyaw, fpitch, cockpit }
 *   I.reset(); I.setCraft(kind); I.dispose()
 */
import { SPEC, clamp, wrap, fwdOf, yawOf, pitchOf, dirOf } from './genre-flight-math.js'

export const FLIGHT_SENS = 0.0022
const FAR_STEP = 0.15, FAR_MAX = 2.5
const MISSILE_SVG = '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path fill="currentColor" d="M12 2.5c1.6 1.4 2.4 3.4 2.4 5.6v8.4H9.6V8.1c0-2.2.8-4.2 2.4-5.6z"/><path d="M9.6 13.5 6.5 17v2.5l3.1-1.6M14.4 13.5l3.1 3.5v2.5l-3.1-1.6M10.6 19.5 12 22l1.4-2.5"/></svg>'
const FLARE_SVG = '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="7" r="3" fill="currentColor"/><path d="M12 11c0 4-4 5-6 10M12 11c0 4 4 5 6 10M12 11v10"/></svg>'

export function makeFlightInput(G, T, L, sim) {
  const I = G.input
  I.bind({
    fire: ['Mouse0', 'Space'], missile: ['Mouse2', 'KeyR'], flare: ['KeyF'], bomb: ['KeyB'], boost: ['ShiftLeft', 'ShiftRight'],
    yawL: ['KeyQ'], yawR: ['KeyE'], lift: ['KeyE'], sink: ['KeyQ'], cockpit: ['KeyC'], free: ['KeyV'], gear: ['KeyG'],
  })
  I.lockPointer(L.renderer.domElement)
  const rig = { yaw: 0, pitch: 0, far: 1, free: false, fyaw: 0, fpitch: 0, cockpit: T.camera === 'cockpit' }
  let kind = sim.player.kind, pad = null, wheel = 0, slider = null, thrTouch = null
  const heli = () => !!SPEC[kind].hover

  // ---------- телефон: кнопки и ползунок тяги ----------
  function makePad() {
    const b = heli()
      ? [{ action: 'fire', icon: 'fire', look: true, size: 92 }, { action: 'missile', icon: MISSILE_SVG }, { action: 'bomb', icon: 'grenade' }, { action: 'lift', icon: 'up' }, { action: 'sink', icon: 'down' }, { action: 'flare', icon: FLARE_SVG }]
      : [{ action: 'fire', icon: 'fire', look: true, size: 92 }, { action: 'missile', icon: MISSILE_SVG }, { action: 'flare', icon: FLARE_SVG }, { action: 'boost', icon: 'dash' }, { action: 'bomb', icon: 'grenade' }]
    pad = G.touch({ joystick: 'left', buttons: b })
    if (G.isTouch && !heli() && !slider) slider = makeSlider()
    if (slider) slider.el.style.display = heli() ? 'none' : ''
  }
  // Ползунок тяги: полоса у правого края, палец ведёт вверх и вниз; значение 0..1 уходит в thrSet.
  function makeSlider() {
    const el = document.createElement('div')
    el.style.cssText = 'position:fixed;right:calc(8px + env(safe-area-inset-right,0px));top:22%;height:34%;width:44px;z-index:9050;border-radius:22px;background:rgba(255,255,255,.14);border:2px solid rgba(255,255,255,.4);touch-action:none'
    const knob = document.createElement('div')
    knob.style.cssText = 'position:absolute;left:3px;right:3px;height:34px;border-radius:17px;background:rgba(255,210,63,.9);pointer-events:none'
    el.appendChild(knob)
    document.body.appendChild(el)
    const set = (v) => { const h = el.clientHeight - 40; knob.style.top = 3 + (1 - v) * Math.max(0, h) + 'px' }
    const at = (e) => { const r = el.getBoundingClientRect(); return clamp(1 - (e.clientY - r.top - 17) / Math.max(1, r.height - 34), 0, 1) }
    let id = null
    el.addEventListener('pointerdown', (e) => { id = e.pointerId; el.setPointerCapture(id); thrTouch = at(e); set(thrTouch); e.preventDefault() })
    el.addEventListener('pointermove', (e) => { if (e.pointerId === id) { thrTouch = at(e); set(thrTouch) } })
    const up = (e) => { if (e.pointerId === id) id = null }
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up)
    set(0.75)
    return { el, set, show(on) { el.style.visibility = on ? '' : 'hidden' } }
  }
  makePad()

  const onWheel = (e) => { wheel += Math.sign(e.deltaY) }
  addEventListener('wheel', onWheel, { passive: true })
  const onHide = () => { if (document.hidden && I.clear) I.clear() }
  document.addEventListener('visibilitychange', onHide)

  function reset() {
    const p = sim.player, f = fwdOf(p.q)
    rig.yaw = yawOf(f); rig.pitch = pitchOf(f); rig.free = false; rig.fyaw = rig.fpitch = 0
    thrTouch = null
    if (slider) slider.set(p.thrT)
    if (I.clear) I.clear()
  }
  function setCraft(k) { if (k === kind) return; kind = k; makePad() }

  // Заполняет inp для sim.step (те же поля читает бот проверки через те же кнопки).
  function read(inp, playing) {
    for (const k of ['aim', 'pitch', 'roll', 'yaw', 'thrUp', 'thrSet', 'fwd', 'strafe', 'lift']) inp[k] = k === 'aim' || k === 'thrSet' ? null : 0
    inp.fire = inp.missile = inp.flare = inp.bomb = inp.boost = inp.gear = false
    if (!playing) { wheel = 0; return inp }
    const a = I.axis(), p = sim.player
    const kx = (I.down('right') ? 1 : 0) - (I.down('left') ? 1 : 0), ky = (I.down('up') ? 1 : 0) - (I.down('down') ? 1 : 0)
    const stick = !kx && !ky && Math.hypot(a.x, a.y) > 0.15
    if (wheel) { rig.far = clamp(rig.far + wheel * FAR_STEP, 1, FAR_MAX); wheel = 0 }
    if (I.pressed('cockpit')) rig.cockpit = !rig.cockpit
    // Обзор: пока держишь V, мышь крутит голову, курс не меняется; отпустил: взгляд плавно назад.
    rig.free = I.down('free')
    const dx = I.look.dx * FLIGHT_SENS, dy = I.look.dy * FLIGHT_SENS
    if (rig.free) { rig.fyaw = clamp(rig.fyaw - dx, -2.6, 2.6); rig.fpitch = clamp(rig.fpitch - dy, -1.2, 1.2) }
    else {
      rig.fyaw *= 0.8; rig.fpitch *= 0.8
      // Самолёт: мышь прямая (вниз = нос вниз); T.invert: true — как ручка, на себя = нос вверх; вертолёт: прицел как в шутере.
      const sy = !heli() && T.invert === true ? -1 : 1
      rig.yaw = wrap(rig.yaw - dx); rig.pitch = clamp(rig.pitch - dy * sy, -1.45, 1.45)
    }
    if (heli()) {
      inp.fwd = ky || (stick ? -a.y : 0)
      inp.strafe = kx || (stick ? a.x : 0)
      inp.lift = (I.down('lift') ? 1 : 0) - (I.down('sink') ? 1 : 0)
      inp.aim = dirOf(rig.yaw, rig.pitch)
      inp.boost = I.down('boost')
    } else {
      if (stick) {
        // Палец ведёт ручку прямо: вверх = нос вверх; кружок курса идёт за носом, чтобы не тянуть обратно.
        inp.pitch = clamp(-a.y, -1, 1); inp.roll = clamp(a.x, -1, 1)
        const f = fwdOf(p.q); rig.yaw = yawOf(f); rig.pitch = pitchOf(f)
      } else inp.aim = dirOf(rig.yaw, rig.pitch)
      inp.roll = inp.roll || kx
      inp.yaw = (I.down('yawR') ? 1 : 0) - (I.down('yawL') ? 1 : 0)
      inp.thrUp = ky
      if (thrTouch != null) { inp.thrSet = thrTouch; thrTouch = null }
      inp.boost = I.down('boost')
      inp.gear = I.pressed('gear')
    }
    inp.fire = I.down('fire')
    inp.missile = I.pressed('missile')
    inp.flare = I.pressed('flare')
    inp.bomb = I.pressed('bomb')
    return inp
  }
  function dispose() {
    removeEventListener('wheel', onWheel)
    document.removeEventListener('visibilitychange', onHide)
    if (slider) slider.el.remove()
  }
  return { rig, read, reset, setCraft, dispose, get pad() { return pad }, showSlider: (on) => slider && slider.show(on) }
}
