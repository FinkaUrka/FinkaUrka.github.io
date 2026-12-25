/*
 * look3d-chase.js: камера погони для L.follow (Дима 22.12.2026, по разбору Low Sun и Critterz: камера, которая
 * с задержкой заходит за спину на поворотах, шире на скорости и смотрит чуть вперёд, даёт игре «дорогое» чувство).
 * Без three, только числа: проверяется в Node (tests/golemChase.test.mjs). look3d.js кладёт итог на камеру.
 *
 *   const c = chase({ turn: 3, speedFov: 10, top: 20, lead: 0.3 }, camera.fov)
 *   c.step(x, z, yaw, dt)   // цель на земле и её поворот (модели набора при yaw 0 смотрят в -z)
 *   c.ang                   // на сколько повернуть смещение камеры и взгляд вокруг вертикали
 *   c.fov                   // поле зрения сейчас (fov0 + speedFov на скорости top и выше)
 *   c.lx, c.lz              // сдвиг взгляда вперёд по ходу: скорость * lead секунд, не дальше 8 метров
 *   c.frame(follow, dt, off, look, camera)  // кадр L.follow: off и look (Vector3) с поворотом и сдвигом, fov камеры
 *
 * turn: true это 3 (за спину примерно за треть секунды), число: скорость догонки в 1/с. Без turn смещение не крутится.
 * Скачок цели больше 200 м/с (новый уровень, возрождение) скоростью не считается.
 */
const TAU = Math.PI * 2
export const wrapAngle = (a) => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI }
const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d)
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))

export function chase(o = {}, fov0 = 60) {
  const turn = o.turn === true ? 3 : clamp(num(o.turn, 0), 0, 30)
  const fovAdd = clamp(num(o.speedFov, 0), -30, 40)
  const top = num(o.top, 20) > 0 ? num(o.top, 20) : 20
  const lead = clamp(num(o.lead, 0), 0, 2)
  const c = { turn, fovAdd, top, lead, on: !!(turn || fovAdd || lead), fov0, fov: fov0, ang: 0, vx: 0, vz: 0, lx: 0, lz: 0, px: 0, pz: 0, first: true }
  c.reset = (x, z, yaw) => {
    c.px = x; c.pz = z; c.vx = c.vz = c.lx = c.lz = 0
    c.ang = turn ? wrapAngle(num(yaw, 0)) : 0
    c.fov = fov0; c.first = false
    return c
  }
  c.step = (x, z, yaw, dt) => {
    if (c.first) return c.reset(x, z, yaw)
    if (!(dt > 0)) return c
    let vx = (x - c.px) / dt, vz = (z - c.pz) / dt
    c.px = x; c.pz = z
    if (vx * vx + vz * vz > 200 * 200) vx = vz = 0
    const kv = 1 - Math.exp(-8 * dt)
    c.vx += (vx - c.vx) * kv; c.vz += (vz - c.vz) * kv
    if (turn) c.ang = wrapAngle(c.ang + wrapAngle(num(yaw, 0) - c.ang) * (1 - Math.exp(-turn * dt)))
    if (lead) {
      let lx = c.vx * lead, lz = c.vz * lead
      const l = Math.hypot(lx, lz)
      if (l > 8) { lx *= 8 / l; lz *= 8 / l }
      c.lx = lx; c.lz = lz
    }
    if (fovAdd) {
      const sp = Math.min(1, Math.hypot(c.vx, c.vz) / top)
      c.fov += (fov0 + fovAdd * sp - c.fov) * (1 - Math.exp(-3 * dt))
    }
    return c
  }
  // Кадр look3d: off и look (Vector3) получают смещение и взгляд L.follow с поворотом и сдвигом вперёд, камера свой fov.
  // Узкий экран (телефон в портрете): камера отъезжает, чтобы влезли все полосы.
  c.frame = (f, dt, off, look, camera) => {
    const far = camera.aspect < 1 ? Math.min(1.9, 1.2 / camera.aspect) : 1
    off.copy(f.off).multiplyScalar(far); look.copy(f.look)
    if (!c.on) return
    let yaw = 0
    if (turn) { try { yaw = typeof f.yaw === 'function' ? num(+f.yaw(), c.ang) : f.target.rotation.y } catch (_) { yaw = c.ang } }
    c.step(f.target.position.x, f.target.position.z, yaw, dt)
    if (turn) { turnY(off, c.ang); turnY(look, c.ang) }
    look.x += c.lx; look.z += c.lz
    if (fovAdd && Math.abs(camera.fov - c.fov) > 0.05) { camera.fov = c.fov; camera.updateProjectionMatrix() }
  }
  return c
}

// Поворот вокруг вертикали как у three (applyAxisAngle по Y): x' = x cos + z sin, z' = z cos - x sin.
export function turnY(v, a) {
  const cs = Math.cos(a), sn = Math.sin(a), x = v.x
  v.x = x * cs + v.z * sn; v.z = v.z * cs - x * sn
  return v
}
