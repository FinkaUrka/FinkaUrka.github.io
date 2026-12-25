/*
 * genre-topdown-break.js: вид сверху (genre-topdown.js) и город бьются кусками и хранят следы по форме
 * (look3d-shatter.js, look3d-decal.js).
 *
 *   const brk = topdownBreak(L, T, sim, view)   // в genre-topdown.js после вида
 *   brk.feel(e)      // каждое событие боя: 'shot' 'kill' 'explode', в городе 'carShot' 'carBoom'
 *   brk.update(dt)   // каждый кадр: новый забег (sim.reset) убирает следы прошлого
 *
 * Бочка взрывается кусками своей модели; гарь от взрыва у стены ложится на стену и землю сразу, кровь брызгает на
 * стену за врагом, пуля оставляет дыру на стене двора или дома, в которую упёрлась. Город: дыры от пуль на кузове
 * машины едут вместе с ней и уходят, когда машина уезжает из вида; стекло машины разлетается от пуль и при взрыве.
 * Телефон (качество low): кусков и следов меньше (пределы в look3d-shatter.js и look3d-decal.js).
 * Выключатели: ?gbreak=0 (бочки и стёкла как раньше), ?gdecal=0 (следов по форме нет).
 */
import { breakOn } from './look3d-shatter.js'
import { decalOn } from './look3d-decal.js'

// Высота стен для следов: двор и комнаты 1.7, дом квартала 2.2, основание рощи 0.5 (как genre-topdown-stage.js).
const WALL_H = 1.7, HOUSE_H = 2.2, GROVE_H = 0.5
const GROVE = { nature: 1, desert: 1, underwater: 1 }, CITY = { modern: 1, cyberpunk: 1 }
// Куски машины: стекло окна и прочие пределы города.
const CAR = { holeGap: 0.08, glass: 0.35 }

export function topdownBreak(L, T, sim, view) {
  const J = L.juice, LAY = sim.layout || {}
  const shatterOn = breakOn() && !!J.shatter, decalsOn = decalOn() && !!J.mark
  const api = { feel() {}, update() {} }
  if (!shatterOn && !decalsOn) return api
  if (shatterOn) J.shatterer.warm()
  // Стены, о которые бьются следы: прямоугольники кварталов и стен (не пропасть, не дверь).
  const walls = []
  if (!LAY.city) for (const b of LAY.blocks || []) {
    if (b.door || b.low) continue
    const h = !b.house ? WALL_H : GROVE[T.setting] ? GROVE_H : CITY[T.setting] ? 0.18 : T.era === 'old' ? 0.4 : HOUSE_H
    walls.push({ x: b.x, z: b.z, w: b.w, d: b.d, h })
  }
  const D = decalsOn ? J.decals : null
  if (D) { D.clear(); D.plane(0); for (const w of walls) if (w.h >= 1) D.box(w.x, 0, w.z, w.w, w.h, w.d) }
  // Точка на стене по лучу из (x, z) вдоль (dx, dz) не дальше far: { x, z, n } или null.
  function wallRay(x, z, dx, dz, far) {
    const l = Math.hypot(dx, dz)
    if (l < 1e-6) return null
    dx /= l; dz /= l
    let best = null
    for (const w of walls) {
      if (w.h < 1) continue
      let t0 = 0, t1 = far, nx = 0, nz = 0
      for (const [o, d, lo, hi, ax] of [[x, dx, w.x - w.w, w.x + w.w, 0], [z, dz, w.z - w.d, w.z + w.d, 1]]) {
        if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) t0 = t1 + 1; continue }
        let a = (lo - o) / d, b = (hi - o) / d, s = -1
        if (a > b) { [a, b] = [b, a]; s = 1 }
        if (a > t0) { t0 = a; nx = ax ? 0 : s; nz = ax ? s : 0 }
        t1 = Math.min(t1, b)
      }
      if (t0 > 0 && t0 <= t1 && (!best || t0 < best.t)) best = { t: t0, x: x + dx * t0, z: z + dz * t0, n: [nx, 0, nz], h: w.h }
    }
    return best
  }
  function wallNear(x, z, far) {
    let best = null
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const h = wallRay(x, z, dx, dz, far); if (h && (!best || h.t < best.t)) best = h }
    return best
  }

  // ---------- бочки ----------
  const kegKind = T.era === 'old' ? 'wood' : 'metal', kegColor = T.era === 'old' ? '#8a5a34' : T.era === 'future' || T.era === 'deep' ? '#4a5168' : '#c8352a'
  const broken = new Set()
  function kegBoom(x, z) {
    const S = sim.S
    S.barrels.forEach((b, i) => {
      const m = view.barrels && view.barrels[i]
      if (b.alive || broken.has(i) || !m || Math.hypot(b.x - x, b.z - z) > 0.6) return
      broken.add(i)
      J.shatter(m, [b.x + 0.05, 0.55, b.z + 0.05], { dir: [0, 1, 0], kind: kegKind, shape: 'cyl', color: kegColor, power: 2.2 })
    })
  }

  // ---------- город: дыры на машинах и стекло ----------
  let holeT = 0
  const glassed = new Set(), ray = new L.THREE.Raycaster(), v0 = new L.THREE.Vector3(), v1 = new L.THREE.Vector3()
  const carMesh = (id) => (view.city && view.city.carOf ? view.city.carOf(id) : null)
  function carShot(e) {
    const m = carMesh(e.car)
    if (!m) return
    const l = Math.hypot(e.dx, e.dz) || 1, dx = e.dx / l, dz = e.dz / l
    if (D && holeT <= 0) {
      holeT = CAR.holeGap
      // Точка на кузове лучом по сеткам машины (они скрыты: город рисует машины пачками, луч их всё равно видит);
      // след плоский по нормали кузова: у машины тысячи мелких треугольников и уровни детализации.
      ray.set(v0.set(e.x - dx * 2.5, 0.75, e.z - dz * 2.5), v1.set(dx, -0.05, dz).normalize())
      ray.far = 6
      const h = ray.intersectObject(m, true).find((q) => !q.object.userData.hull)
      if (h && h.face) J.mark(h.point, h.face.normal.clone().transformDirection(h.object.matrixWorld), 'hole', { on: m, alive: () => carMesh(e.car) === m, flat: true, lift: 0.015, size: 0.24 })
    }
    if (shatterOn && !glassed.has(e.car) && Math.random() < CAR.glass) {
      glassed.add(e.car)
      J.shatter({ shape: 'pane', size: [0.9, 0.42, 0.04], at: [e.x - dx * 0.2, 0.95, e.z - dz * 0.2], rot: Math.atan2(dx, dz) }, [e.x - dx * 0.2, 1.15, e.z - dz * 0.2], { dir: [dx, 0.2, dz], kind: 'glass', power: 0.8 })
    }
  }
  function carBoom(e) {
    glassed.delete(e.car)
    if (!shatterOn) return
    for (const s of [-1, 1]) J.shatter({ shape: 'pane', size: [1.2, 0.45, 0.04], at: [e.x + s * 0.5, 1.0, e.z], rot: Math.PI / 2 }, [e.x + s * 0.5, 1.2, e.z], { dir: [s, 0.8, 0], kind: 'glass', power: 2 })
  }

  let S0 = sim.S
  api.feel = (e) => {
    switch (e.type) {
      case 'shot': {
        if (!D || !e.to || !walls.length) break
        // Пуля упёрлась в стену: дыра на её грани на высоте выстрела.
        const h = wallRay(e.x, e.z, e.to[0] - e.x, e.to[1] - e.z, Math.hypot(e.to[0] - e.x, e.to[1] - e.z) + 0.3)
        if (h && Math.hypot(h.x - e.to[0], h.z - e.to[1]) < 0.4) J.mark([h.x, Math.min(0.95, h.h - 0.2), h.z], h.n, 'hole', { size: 0.24 })
        break
      }
      case 'kill': {
        if (!D || e.quiet || Math.random() > 0.6) break
        const h = wallRay(e.e.x, e.e.z, e.dx || 0, e.dz || 0, 2.4)
        if (h) J.mark([h.x, Math.min(0.8, h.h * 0.5), h.z], h.n, 'blood', { size: 1 + 0.3 * (e.e.size || 1) })
        break
      }
      case 'explode': {
        if (e.src === 'barrel' && shatterOn) kegBoom(e.x, e.z)
        if (D && e.src !== 'gun') { const w = wallNear(e.x, e.z, Math.min(2, e.r * 0.6)); if (w) J.mark([w.x, 0.45, w.z], w.n, 'scorch', { size: Math.min(2.8, e.r * 0.75), alpha: 0.8 }) }
        break
      }
      case 'carShot': carShot(e); break
      case 'carBoom': carBoom(e); break
    }
  }
  api.update = (dt) => {
    holeT -= dt
    if (sim.S !== S0) { S0 = sim.S; broken.clear(); glassed.clear(); if (D) D.clear() }
  }
  return api
}
