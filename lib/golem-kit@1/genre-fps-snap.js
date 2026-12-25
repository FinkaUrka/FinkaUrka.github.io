/*
 * genre-fps-snap.js: the state of the fight for the walker bot and Golem.test.state (numbers and lists of numbers only).
 *
 *   const snapshot = makeSnap(X)      // X: live parts of the sim (genre-fps-sim.js), read on every call
 *   X: { Wd, GOAL, r (hero radius), eye(), underAim(), S, guns, goal, bm, nades, nadeMax, team }
 *
 * Moved out of genre-fps-sim.js as is: the fields and their order are the same.
 */
import { body, ST } from './genre-fps-ai.js'

const ROLE_CODE = { melee: 0, shooter: 1, runner: 2, tank: 3, bomber: 4, boss: 5 }
const KIND = { heal: 0, ammo: 1, armor: 2, gun: 3, nade: 4 }
const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100

export function makeSnap(X) {
  const Wd = X.Wd
  return function snapshot() {
    const S = X.S, guns = X.guns, goal = X.goal, TEAM = X.team, H = S.hero, ey = X.eye()
    const foes = S.enemies.map((e) => {
      const b = body(e), d = Math.hypot(e.x - H.x, e.z - H.z)
      const vis = d < 45 && (Wd.los(H.x, ey, H.z, e.x, b.headY, e.z) || Wd.los(H.x, ey, H.z, e.x, (e.y + b.top) / 2, e.z)) ? 1 : 0
      return [r1(e.x), r2(b.mid || (e.y + b.top) * 0.55), r1(e.z), r2(b.headY), r1(d), ROLE_CODE[e.role], ST[e.st] || 0, vis, e.id, r2(b.r), e.alert ? 1 : 0, r1(e.vx), r1(e.vz), r2(Math.max(0, e.t))]
    }).sort((a, b) => b[7] - a[7] || a[4] - b[4]).slice(0, 16)
    const shots = S.shots.map((s) => [r1(s.x), r2(s.y), r1(s.z), r1(s.vx), r1(s.vy), r1(s.vz), Math.hypot(s.x - H.x, s.z - H.z), s.low ? 1 : 0]).sort((a, b) => a[6] - b[6]).slice(0, 12).map((s) => [s[0], s[1], s[2], s[3], s[4], s[5], s[7]])
    const g = guns.state(), b = S.boss, a = goal.anchor()
    // Where to walk to reach the goal point: along the distance field (doors open on their own, the locked one after the key).
    let go = [a[0], a[1]]
    if (Math.hypot(a[0] - H.x, a[1] - H.z) > 0.8) { const f = Wd.field(Wd.cellX(a[0]), Wd.cellZ(a[1])), p = Wd.step(f, H.x, H.z, 5, X.r + 0.08); if (p) go = p }
    return {
      t: r1(S.t), x: r1(H.x), y: r2(H.y), z: r1(H.z), yaw: r2(H.yaw), pitch: r2(H.pitch), eye: r2(ey), ground: H.ground, crouch: H.crouch, ads: r2(H.ads), hp: Math.round(H.hp), max: H.max, armor: Math.round(H.armor),
      score: S.score, kills: S.kills, heads: S.heads, wave: S.wave, waves: S.waves, won: S.won, lost: S.lost, alive: S.enemies.length, alerted: S.alerted,
      foes, aim: X.underAim(), shots, marks: S.marks.map((m) => [r1(m.x), r1(m.z), m.r]),
      drops: S.drops.map((p) => [r1(p.x), r1(p.z), KIND[p.kind], Wd.walkLine(H.x, H.z, p.x, p.z, X.r) ? 1 : 0]),
      barrels: S.barrels.filter((o) => o.alive).map((o) => [r1(o.x), r1(o.z)]),
      gun: g.gun, mag: g.mag, reserve: g.reserve, reloading: g.reloading, guns: guns.list.length, range: (guns.def || {}).range || 50,
      boss: b ? { hp: r2(b.hp / b.max), phase: b.phase, x: r1(b.x), z: r1(b.z), st: ST[b.st] || 0, alert: b.alert } : null,
      key: S.key, balance: X.bm.state(), nades: H.nades, nadeMax: X.nadeMax, live: X.nades.snap(),
      goal: { type: X.GOAL, x: r1(a[0]), z: r1(a[1]), ring: a[2], go: [r1(go[0]), r1(go[1])], ...goal.snap() },
      obj: S.obj ? { x: r1(S.obj.x), z: r1(S.obj.z), r: S.obj.r, hp: Math.round(S.obj.hp), max: S.obj.max } : null,
      ...(TEAM ? { team: TEAM.snap(), allies: S.allies.map((a) => [r1(a.x), r1(a.z), Math.round(a.hp), a.tg ? 1 : 0]), dead: !!H.dead } : {}),
    }
  }
}
