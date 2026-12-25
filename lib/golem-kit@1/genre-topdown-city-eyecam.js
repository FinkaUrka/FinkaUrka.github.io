/*
 * genre-topdown-city-eyecam.js: камера «из-за спины» города в сцене look3d (тема camera: 'behind'). Расчёт угла,
 * пружины у стен и управления без three: genre-topdown-city-eye.js. Здесь:
 *   - камера ставится сама (L.follow выключен), угол обзора шире, туман и дальняя плоскость ближе (дальние дома
 *     в дымке заката, их не рисуем: телефон тянет), рамка тени перед героем по взгляду;
 *   - прицел в середине экрана (пешком, на ПК), краснеет на цели; aim(S) точка выстрела: по взгляду камеры с
 *     доводкой на врага в узком конусе (мышь не обязана попасть пиксель в пиксель).
 *
 *   const ec = makeEyeCam(L, T, sim, { touch })
 *   ec.rig                        // genre-topdown-city-eye.js: look, turn, stick, yaw
 *   ec.place(dt, S)               // каждый кадр до L.render
 *   ec.aim(S, on) -> { x, z, e }  // точка выстрела по взгляду и цель доводки (e или null)
 *   ec.reset(S)
 */
import * as THREE from 'three'
import { makeEyeRig, EYE } from './genre-topdown-city-eye.js'
import { shadeFrame, shadeAt } from './look3d-camera.js'

// Доводка прицела: враг не дальше AIM_R метров в конусе AIM_CONE радиан от взгляда.
const AIM_R = 34, AIM_CONE = 0.16
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a }

export function makeEyeCam(L, T, sim, o = {}) {
  const LAY = sim.layout, c = LAY.city, cam = L.camera, touch = !!o.touch
  const houses = LAY.blocks, W = c.W + 2.6, D = c.D + 2.6
  // Камера не уходит в дом и за кольцо домов вокруг города (с моря простор).
  const solid = (x, z) => {
    if (Math.abs(x) > W || z > D || (!c.sea && z < -D)) return true
    for (const b of houses) if (Math.abs(x - b.x) < b.w + 0.25 && Math.abs(z - b.z) < b.d + 0.25) return true
    return false
  }
  const rig = makeEyeRig({ solid, touch })
  // Дом между героем и врагом: доводка на него не идёт.
  const wall = (x0, z0, x1, z1, d) => {
    for (let t = 1; t < d; t += 0.8) { const x = x0 + (x1 - x0) * t / d, z = z0 + (z1 - z0) * t / d; for (const b of houses) if (Math.abs(x - b.x) < b.w && Math.abs(z - b.z) < b.d) return true }
    return false
  }
  // Туман ближе: с земли видно до кольца домов; дальше дымка цвета горизонта.
  const fog = L.scene.fog, near = touch ? 20 : 34, far = touch ? 80 : 125
  if (fog && fog.isFog) { fog.near = near; fog.far = far }
  cam.fov = touch ? EYE.fovTouch : EYE.fov; cam.near = 0.15; cam.far = far + 15; cam.updateProjectionMatrix()
  const SH = touch ? 20 : 26
  shadeFrame(L, SH)

  // Прицел: кольцо с точкой посередине экрана (только пешком и не на телефоне: там автоприцел набора).
  const cross = document.createElement('div')
  cross.style.cssText = 'position:fixed;left:50%;top:50%;width:22px;height:22px;margin:-11px 0 0 -11px;border:2px solid rgba(255,255,255,.85);border-radius:50%;box-shadow:0 0 0 1px rgba(0,0,0,.35),inset 0 0 0 1px rgba(0,0,0,.25);pointer-events:none;z-index:9290;display:none'
  const dot = document.createElement('i')
  dot.style.cssText = 'position:absolute;left:8px;top:8px;width:2px;height:2px;border-radius:50%;background:#fff;box-shadow:0 0 0 1px rgba(0,0,0,.4)'
  cross.appendChild(dot)
  document.body.appendChild(cross)
  let crossOn = false, crossHot = false
  const showCross = (on, hot) => {
    if (on !== crossOn) { crossOn = on; cross.style.display = on ? 'block' : 'none' }
    if (hot !== crossHot) { crossHot = hot; cross.style.borderColor = hot ? '#ff4d5e' : 'rgba(255,255,255,.85)'; dot.style.background = hot ? '#ff4d5e' : '#fff' }
  }

  const tmp = new THREE.Vector3()
  function place(dt, S) {
    const K = S.city, H = S.hero, car = K && K.car
    rig.update(dt, { x: car ? car.x : H.x, z: car ? car.z : H.z, car: car ? { a: car.a, v: car.v, s: car.s || 0 } : null, mx: H.moving ? H.dx : 0, mz: H.moving ? H.dz : 0 })
    cam.position.set(rig.cam.x, rig.cam.y, rig.cam.z)
    cam.lookAt(tmp.set(rig.at.x, rig.at.y, rig.at.z))
    shadeAt(L, rig.at.x + rig.fwd[0] * (SH * 0.45), rig.at.z + rig.fwd[1] * (SH * 0.45))
  }
  // Точка выстрела по взгляду камеры и враг в узком конусе (ближний к линии взгляда).
  function aim(S, on) {
    const H = S.hero, fx = rig.fwd[0], fz = rig.fwd[1], course = Math.atan2(fz, fx)
    let best = null, bk = 1e9
    for (const e of S.enemies) {
      if (e.hp <= 0 || e.calm) continue
      const dx = e.x - H.x, dz = e.z - H.z, d = Math.hypot(dx, dz)
      if (d > AIM_R || d < 0.5) continue
      const da = Math.abs(wrap(Math.atan2(dz, dx) - course))
      if (da > AIM_CONE + Math.atan2(e.r || 0.5, d)) continue
      if (wall(H.x, H.z, e.x, e.z, d)) continue
      const k = da * d + d * 0.05
      if (k < bk) { bk = k; best = e }
    }
    showCross(!!on && !touch && !(S.city && S.city.car), !!best)
    return best ? { x: best.x, z: best.z, e: best } : { x: H.x + fx * 25, z: H.z + fz * 25, e: null }
  }
  return {
    rig, place, aim,
    hide() { showCross(false, false) },
    reset(S) { const H = S.hero; rig.reset(H.x, H.z, H.aim); place(0, S) },
  }
}
