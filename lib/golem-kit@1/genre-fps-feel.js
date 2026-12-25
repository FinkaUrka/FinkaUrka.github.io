// по мотивам Doodle District (doodleshooter.vercel.app)
// genre-fps-feel.js: «ощущение героя» для вида от первого лица движка genre-fps (камера и ствол в руке).
// Пружина просадки при посадке, покачивание и шаги от реальной скорости, крен подката, тряска после сильной посадки.
// Логику (время «койота», запоминание прыжка, подкат, выход из бега) считает genre-fps-sim.js, её числа там в HERO_FEEL.
// Все числа вида ниже, в FEEL: их можно крутить, ничего не ломая.

export const FEEL = {
  // Просадка при посадке: пружина (жёсткость k, демпфирование d). Толчок −(base + gain·L), где L = скорость падения / per,
  // не больше max. Камера уходит вниз на cam метров на единицу пружины, ствол на gun (доля для weapon.js).
  // Прыжок толкает пружину на jump (ствол чуть приседает перед взлётом), подкат на slide.
  // У образца cam 0.07 и gun 0.08: посадку почти не видно, прежняя просадка была заметнее; взято сильнее.
  land: { k: 170, d: 15, per: 14, max: 1.5, base: 0.5, gain: 6, cam: 0.2, gun: 0.2, jump: -1.2, slide: -2.5 },
  // Тряска после сильной посадки (L больше from): сила L·amount, спад rate в секунду; вибрация телефона и геймпада.
  shake: { from: 0.8, amount: 0.15, rate: 7, pos: 0.07, rot: 0.035, buzz: 80 },
  // Покачивание: размах amp = скорость / per (от min до max), выход на размах со скоростью rate.
  // Шаг (полпериода качания) длиной stride0 + strideK·скорость метров: частота растёт со скоростью.
  // Камера: вверх-вниз y, вбок x метров, крен roll радиан на единицу размаха. В прицеле остаётся ads доли.
  bob: { per: 7, min: 0.3, max: 1.4, rate: 8, moving: 0.6, stride0: 1.4, strideK: 0.1, y: 0.03, x: 0.018, roll: 0.004, ads: 0.15 },
  // Подкат: крен камеры (рад) пружиной k, d; обзор шире на fov градусов.
  slide: { tilt: -0.08, k: 90, d: 14, fov: 4 },
  // Присед: на столько градусов уже обзор (ощущение «пригнулся»).
  crouch: { fov: -2 },
  // Ствол в руке (look3d-guns.js): просадка вниз gunY и носом вверх gunRx на единицу feel.gunDip.
  gun: { y: 0.35, rx: 0.5 },
}

// Пружина: value тянется к target, kick(v) толкает скоростью. Шаг дробится, если кадр длинный.
export class Spring {
  constructor(k = 120, d = 14) { this.value = 0; this.vel = 0; this.target = 0; this.k = k; this.d = d }
  update(dt) {
    const n = dt > 0.02 ? Math.ceil(dt / 0.01) : 1, h = dt / n
    for (let i = 0; i < n; i++) { const a = (this.target - this.value) * this.k - this.vel * this.d; this.vel += a * h; this.value += this.vel * h }
    return this.value
  }
  kick(v) { this.vel += v }
  set(v) { this.value = v; this.vel = 0 }
}

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

// Ощущение своего героя. Раз в кадр update(dt, s), s: { speed (м/с по земле), ground, ads (0..1), slide, crouch (0..1) }.
// Наружу: eyeY (сдвиг глаза по высоте), eyeX (вбок), roll, fov (прибавка в градусах), shake (тряска), gunDip (просадка
// ствола), phase и amp (фаза и размах шага для ствола). onStep(сила 0..1) зовётся на каждом шаге (звук по пути).
export function makeFeel(F = FEEL) {
  const dip = new Spring(F.land.k, F.land.d), tilt = new Spring(F.slide.k, F.slide.d)
  let phase = 0, amp = 0, shake = 0, t = 0, wasSlide = false
  const o = {
    eyeY: 0, eyeX: 0, roll: 0, fov: 0, pitch: 0, yaw: 0, gunDip: 0, phase: 0, amp: 0, shakeNow: 0, onStep: null, onBuzz: null,
    // Посадка со скоростью падения v (м/с): пружина вниз, после сильной тряска и вибрация.
    land(v) {
      const L = clamp(v / F.land.per, 0, F.land.max)
      dip.kick(-(L * F.land.gain + F.land.base))
      if (L > F.shake.from) { shake += L * F.shake.amount; if (o.onBuzz) o.onBuzz(L) }
      return L
    },
    jump() { dip.kick(F.land.jump) },
    // Сброс (новый бой, гибель).
    reset() { dip.set(0); tilt.set(0); tilt.target = 0; phase = 0; amp = 0; shake = 0; wasSlide = false; o.fov = 0 },
    update(dt, s) {
      t += dt
      if (s.slide && !wasSlide) dip.kick(F.land.slide)
      wasSlide = !!s.slide
      dip.update(dt)
      tilt.target = s.slide ? F.slide.tilt : 0
      tilt.update(dt)
      const B = F.bob, sp = s.speed || 0, moving = s.ground && sp > B.moving && !s.slide
      amp += ((moving ? clamp(sp / B.per, B.min, B.max) : 0) - amp) * (1 - Math.exp(-B.rate * dt))
      if (moving) {
        // Шаг это полпериода: фаза растёт на π за stride метров. Шаг (звук) на каждом переходе через kπ.
        const before = Math.floor(phase / Math.PI)
        phase += (dt * sp * Math.PI) / (B.stride0 + B.strideK * sp)
        if (Math.floor(phase / Math.PI) !== before && o.onStep) o.onStep(clamp(sp / 8, 0.3, 1))
      }
      const quiet = 1 - (1 - B.ads) * clamp(s.ads || 0, 0, 1), a = amp * quiet
      shake *= Math.exp(-F.shake.rate * dt)
      const sh = Math.min(shake, 1.2)
      // Тряска плавным шумом из трёх синусов (не прыгает от частоты кадров).
      const nz = (k) => Math.sin(t * 61 + k) * 0.5 + Math.sin(t * 37 + k * 2.3) * 0.3 + Math.sin(t * 89 + k * 4.1) * 0.2
      o.eyeY = dip.value * F.land.cam + Math.abs(Math.sin(phase)) * B.y * a + nz(1) * sh * F.shake.pos * 0.5
      o.eyeX = Math.cos(phase * 0.5) * B.x * a + nz(2) * sh * F.shake.pos * 0.5
      o.roll = tilt.value + Math.sin(phase * 0.5) * B.roll * a
      o.pitch = nz(3) * sh * F.shake.rot * 0.5
      o.yaw = nz(4) * sh * F.shake.rot * 0.5
      const fovTo = (s.slide ? F.slide.fov : 0) + F.crouch.fov * (s.slide ? 0 : clamp(s.crouch || 0, 0, 1))
      o.fov += (fovTo - o.fov) * (1 - Math.exp(-8 * dt))
      o.gunDip = clamp(-dip.value * F.land.gun, -0.5, 0.5)
      o.phase = phase; o.amp = amp; o.shakeNow = sh
      return o
    },
    get dip() { return dip.value },
    get tilt() { return tilt.value },
  }
  return o
}
