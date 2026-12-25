/*
 * look3d-human-crowd.js: толпа людей (look3d-human.js): бродят по кругу, идут к своей точке, стоят, иногда бегут,
 * обходят соседей. Число в пределах CROWD_MAX и свободных мест набора людей.
 *
 *   const c = H.crowd({ count: 60, center: [0, 0], radius: 14, run: 0.15, seed: 1, look: { kind: 'soldier' } })
 *   c.update(dt)  // до H.update(dt); c.people — люди (p.attack(), p.die() как у одиночных)
 * Без DOM: тесты гоняют под node.
 */
import { seeded } from './look3d-human-look.js'

export const CROWD_MAX = 120
export const crowdCount = (n, room = CROWD_MAX) => Math.max(0, Math.min(CROWD_MAX, Math.floor(room), Math.floor(+n || 0)))

const TAU = Math.PI * 2
const wrap = (a) => a - Math.round(a / TAU) * TAU
const yawTo = (dx, dz) => Math.atan2(dx, dz) - Math.PI

export function makeCrowd(H, o = {}) {
  const n = crowdCount(o.count === undefined ? 60 : o.count, H.cap - H.count)
  const r = seeded(o.seed || 1)
  const cx = (o.center && o.center[0]) || 0, cz = (o.center && o.center[1]) || 0, R = o.radius || 14
  const runShare = o.run === undefined ? 0.15 : o.run
  const point = () => { const a = r() * TAU, d = R * Math.sqrt(r()); return [cx + Math.cos(a) * d, cz + Math.sin(a) * d] }
  const agents = []
  for (let i = 0; i < n; i++) {
    const [x, z] = point()
    const p = H.add({ ...(o.look || {}), seed: (o.seed || 1) * 1000 + i, at: [x, 0, z], yaw: r() * TAU })
    if (!p) break
    agents.push({ p, tx: x, tz: z, wait: r() * 3, run: false })
  }
  const people = agents.map((a) => a.p)

  function update(dt) {
    for (const a of agents) {
      const p = a.p
      if (p.dead || p.M.act) { if (!p.dead) p.speed *= 0.9; continue }
      if (a.wait > 0) {
        a.wait -= dt
        p.speed = 0
        if (a.wait <= 0) { [a.tx, a.tz] = point(); a.run = r() < runShare }
        continue
      }
      const dx = a.tx - p.position.x, dz = a.tz - p.position.z, d = Math.hypot(dx, dz)
      if (d < 0.6 * p.scale) { a.wait = 0.8 + r() * 4; p.speed = 0; continue }
      // поворот к цели с пределом скорости поворота; на крутом повороте медленнее
      const err = wrap(yawTo(dx, dz) - p.yaw)
      const turn = (a.run ? 3.5 : 2.6) * dt
      p.yaw = wrap(p.yaw + Math.max(-turn, Math.min(turn, err)))
      let sp = (a.run ? 3.6 : 1.3 + 0.2 * ((p.seed % 7) / 7)) * p.scale * Math.max(0.25, Math.cos(err))
      // соседи впереди: притормозить и отвернуть
      const th = p.yaw + Math.PI, fx = Math.sin(th), fz = Math.cos(th)
      for (const b of agents) {
        if (b === a || b.p.dead) continue
        const ox = b.p.position.x - p.position.x, oz = b.p.position.z - p.position.z, od = Math.hypot(ox, oz)
        const near = 0.9 * (p.scale + b.p.scale) * 0.5
        if (od > near * 1.6 || od < 1e-4) continue
        const ahead = (ox * fx + oz * fz) / od
        if (ahead > 0.3) { sp *= Math.min(1, od / (near * 1.6)); p.yaw = wrap(p.yaw + (ox * fz - oz * fx > 0 ? -1 : 1) * dt * 1.5) }
        if (od < near) { p.position.x -= (ox / od) * (near - od) * 0.5; p.position.z -= (oz / od) * (near - od) * 0.5 }
      }
      p.speed = sp
    }
  }
  return { people, agents, update, get count() { return agents.length } }
}
