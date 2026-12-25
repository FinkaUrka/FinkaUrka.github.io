/*
 * genre-blocks-mobs.js: ночные жители и животные движка «мир из блоков» (genre-blocks.js). Без three и DOM.
 *
 * Ночью жители появляются вокруг героя на земле (не ближе 13 блоков и не рядом со светильником), их число растёт
 * с каждой ночью (в первую разом трое, дальше больше и чаще); на рассвете они гибнут. Роли: walker (идёт и бьёт), runner (быстрый), flyer (летит напрямик),
 * bomber (подходит, шипит 1,3 с и взрывается: урон и яма в мягких блоках), brute (медленный и крепкий).
 * Ходят по блокам как герой: упор в стены, прыжок на ступень, обход вбок, плавание. Бьют, только когда между ними и
 * героем нет блоков: стена укрытия защищает. Животные бродят днём и ночью,
 * убегают от удара, дают еду.
 */
import { GRAV, EYE } from './genre-blocks-data.js'
import { rayBox } from './genre-blocks-world.js'

const MAX_HOSTILE = 12, MAX_ANIMALS = 8
const r1 = (v) => Math.round(v * 10) / 10 + 0
const HW = 0.3, HH = 1.7

export function makeMobs(T, sim) {
  const defs = T.mobs, ids = Object.keys(defs), animals = T.animals, bal = T.balance
  const byId = new Map([...ids.map((k) => [k, defs[k]]), ...animals.map((a) => [a.id, a])])
  let uid = 1, spawnT = 0
  const defOf = (m) => byId.get(m.kind)
  const hostile = (m) => m.role !== 'animal'

  function add(def, x, y, z) {
    const hp = def.hp * (def.role === 'animal' ? 1 : bal.mobHp)
    const m = { id: uid++, kind: def.id, role: def.role, x, y, z, vx: 0, vy: 0, vz: 0, yaw: sim.rnd() * 6.28, hp, max: hp, size: def.size, st: def.role === 'animal' ? 'idle' : 'chase', t: 0, cd: 0.6, ground: false, sideT: 0, side: 1, hurtT: 0, slow: 0, wx: 0, wz: 0 }
    sim.S.mobs.push(m)
    return m
  }
  // Место на земле в кольце вокруг героя: не в жидкости, не у светильника.
  function spot(min, max, lamps) {
    const W = sim.world, H = sim.S.hero, R = sim.rnd
    for (let i = 0; i < 10; i++) {
      const a = R() * 6.283, d = min + R() * (max - min), x = Math.floor(H.x + Math.cos(a) * d), z = Math.floor(H.z + Math.sin(a) * d)
      if (x < 2 || z < 2 || x >= W.W - 2 || z >= W.D - 2) continue
      const y = W.standNear(x, z, Math.floor(H.y), 8, 10)
      if (y < 0 || W.liquid(x, y, z) || W.liquid(x, y - 1, z)) continue
      if (lamps && W.lampWithin(x, y, z, 7)) continue
      return [x + 0.5, y, z + 0.5]
    }
    return null
  }
  function pickDef(night) {
    const list = ids.map((k) => defs[k]).filter((d) => d.from <= night && d.w > 0)
    let sum = 0
    for (const d of list) sum += d.w
    let r = sim.rnd() * sum
    for (const d of list) { if ((r -= d.w) <= 0) return d }
    return list[0] || null
  }
  function fillAnimals(far) {
    if (!animals.length) return
    const want = Math.min(MAX_ANIMALS, Math.round(sim.world.W * sim.world.D / 1500)), have = sim.S.mobs.filter((m) => !hostile(m)).length
    for (let i = have; i < want; i++) { const p = spot(far, far + 28, false); if (p) add(animals[Math.floor(sim.rnd() * animals.length)], p[0], p[1], p[2]) }
  }

  function remove(m) { const i = sim.S.mobs.indexOf(m); if (i >= 0) sim.S.mobs.splice(i, 1); m.hp = 0 }
  function kill(m, why) {
    const S = sim.S, d = defOf(m)
    remove(m)
    sim.emit('kill', { id: m.id, kind: m.kind, role: m.role, name: d ? d.name : '', x: r1(m.x), y: r1(m.y), z: r1(m.z), why })
    if (why !== 'hero') return
    S.stats.kills++
    if (hostile(m)) S.score += 10
    const drop = d && d.drop
    if (drop && sim.bodies) sim.drops.spawn(drop, 1, m.x, m.y + 0.5, m.z, { own: true })
    else if (drop && !sim.creative && sim.give(drop, 1)) { sim.emit('pickup', { key: drop, n: 1, x: m.x, y: m.y + 0.5, z: m.z }); sim.goal.got(drop, 1) }
  }
  function damage(m, dmg, dx, dz) {
    if (!m || m.hp <= 0) return false
    m.hp -= dmg; m.hurtT = 0.3
    const l = Math.hypot(dx, dz) || 1
    m.vx += dx / l * 5.5; m.vz += dz / l * 5.5
    if (m.ground) m.vy = 4.2
    if (m.st === 'wind') m.st = 'chase'
    if (!hostile(m)) { m.st = 'flee'; m.t = 4 }
    sim.emit('hit', { id: m.id, kind: m.kind, role: m.role, dmg, hp: Math.max(0, Math.round(m.hp)), x: r1(m.x), y: r1(m.y + m.size), z: r1(m.z) })
    if (m.hp <= 0) kill(m, 'hero')
    return true
  }
  // Жители рядом со взрывом: урон 12; push: ещё и отбрасывает (живой мир, genre-blocks-phys.js).
  function shock(x, y, z, r, src, push) {
    for (const m of sim.S.mobs.slice()) {
      const dx = m.x - x, dy = m.y - y, dz = m.z - z, d = Math.hypot(dx, dy, dz)
      if (m === src || d >= r + 0.5) continue
      m.hp -= 12
      if (push) { const l = Math.hypot(dx, dz) || 1, k = 7 * (1 - d / (r + 0.5)); m.vx += dx / l * k; m.vz += dz / l * k; m.vy = Math.max(m.vy, 3 + k * 0.5); m.hurtT = 0.3 }
      if (m.hp <= 0) kill(m, 'boom')
    }
  }
  // Взрыв: яма в мягких блоках, урон герою и соседям. В живом мире (world.physics) воронку, цепочку и обломки
  // считает genre-blocks-phys.js; радиус и урон те же.
  function explode(x, y, z, r, dmg, src) {
    if (sim.phys.on) return sim.phys.blast(x, y, z, r, { dmg, src })
    const W = sim.world, S = sim.S, H = S.hero, R = Math.ceil(r)
    for (let dy = -R; dy <= R; dy++) for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      if (dx * dx + dy * dy + dz * dz > r * r) continue
      const bx = Math.floor(x) + dx, by = Math.floor(y) + dy, bz = Math.floor(z) + dz, b = W.blocks[W.get(bx, by, bz)]
      if (b && b.hard >= 0 && b.hard < 4.5 && !b.liquid && b.key !== 'relic' && b.key !== 'air') sim.breakBlock(bx, by, bz, 'boom')
    }
    sim.emit('explode', { x: r1(x), y: r1(y), z: r1(z), r })
    const d = Math.hypot(H.x - x, H.y + 0.9 - y, H.z - z)
    if (dmg > 0 && d < r + 1.6) sim.hurt(Math.max(1, Math.round(dmg * (1 - d / (r + 1.6)))), x, z, 'boom')
    for (const m of S.mobs.slice()) if (m !== src && Math.hypot(m.x - x, m.y - y, m.z - z) < r + 0.5) { m.hp -= 12; if (m.hp <= 0) kill(m, 'boom') }
  }

  function walk(m, def, dt, wx, wz, speed) {
    const W = sim.world, grav = GRAV * T.world.gravity
    const t = Math.min(1, 9 * dt)
    m.vx += (wx * speed - m.vx) * t; m.vz += (wz * speed - m.vz) * t
    const fx = Math.floor(m.x), fz = Math.floor(m.z), wet = W.liquid(fx, Math.floor(m.y + 0.3), fz)
    if (wet) { m.vy += (2.4 - m.vy) * Math.min(1, 4 * dt); if (W.blocks[wet].key === 'lava') m.hp -= 6 * dt } else m.vy -= grav * dt
    const res = W.move(m, HW * m.size, HH * m.size, dt)
    m.ground = res.ground
    if (res.wall && m.ground && speed > 0.2) {
      // Ступень в блок: прыжок. Стена выше: шаг вбок на время.
      const ax = Math.floor(m.x + wx * 0.8), az = Math.floor(m.z + wz * 0.8), fy = Math.floor(m.y + 0.01)
      if (W.solid(ax, fy, az) && !W.solid(ax, fy + 1, az) && !W.solid(ax, fy + 2, az) && !W.solid(fx, fy + 2, fz)) m.vy = 7.6
      else if (m.sideT <= 0) { m.sideT = 0.9; m.side = sim.rnd() < 0.5 ? 1 : -1 }
    }
    if (Math.hypot(m.vx, m.vz) > 0.3) m.yaw = Math.atan2(-m.vx, -m.vz)
    if (m.y < -4) remove(m)
  }
  // Между жителем и героем нет блоков: сквозь стену укрытия не бьют и не взрываются.
  function clear(m) {
    const H = sim.S.hero, W = sim.world, oy = m.y + HH * m.size * 0.6, dx = H.x - m.x, dy = H.y + 1 - oy, dz = H.z - m.z, l = Math.hypot(dx, dy, dz)
    return l < 0.3 || !W.ray(m.x, oy, m.z, dx / l, dy / l, dz / l, l, false, true)
  }
  function stepHostile(m, dt) {
    const S = sim.S, H = S.hero, def = defOf(m), W = sim.world
    const dx = H.x - m.x, dz = H.z - m.z, dy = H.y - m.y, d = Math.hypot(dx, dz), d3 = Math.hypot(dx, dy + 0.4, dz)
    m.cd -= dt; if (m.sideT > 0) m.sideT -= dt
    if (d > 70) return remove(m)
    const reach = 1.6 + 0.5 * m.size, hunt = !S.lost && !S.won
    if (m.role === 'flyer') {
      // Летун: к голове героя напрямик, упёрся — вверх.
      const tx = dx, ty = dy + 1.3, tz = dz, l = Math.hypot(tx, ty, tz) || 1, sp = hunt ? def.speed : 0, t = Math.min(1, 5 * dt)
      m.vx += (tx / l * sp - m.vx) * t; m.vy += (ty / l * sp - m.vy) * t; m.vz += (tz / l * sp - m.vz) * t
      const res = W.move(m, HW * m.size, HH * m.size * 0.6, dt)
      if (res.wall) m.vy = 2.5
      m.ground = false
      if (d > 0.3) m.yaw = Math.atan2(-dx, -dz)
      if (hunt && l < 1.5 && m.cd <= 0 && clear(m)) { m.cd = 1.1; sim.emit('attack', { id: m.id, kind: m.kind }); sim.hurt(def.damage * bal.mobDamage, m.x, m.z, def.name) }
      return
    }
    if (m.st === 'wind') {
      walk(m, def, dt, 0, 0, 0)
      if ((m.t -= dt) <= 0) { m.st = 'chase'; m.cd = 0.9; if (hunt && d < reach + 0.5 && Math.abs(dy) < 2 && clear(m)) sim.hurt(def.damage * bal.mobDamage, m.x, m.z, def.name) }
      return
    }
    if (m.st === 'fuse') {
      walk(m, def, dt, 0, 0, 0)
      if (d3 > 4.6) { m.st = 'chase'; m.cd = 0.5; return }
      if ((m.t -= dt) <= 0) { remove(m); explode(m.x, m.y + 0.8, m.z, 2.6, def.damage * bal.mobDamage, m); sim.emit('kill', { id: m.id, kind: m.kind, role: m.role, name: def.name, x: r1(m.x), y: r1(m.y), z: r1(m.z), why: 'boom' }) }
      return
    }
    if (hunt && d < reach && Math.abs(dy) < 1.6 && m.cd <= 0 && clear(m)) {
      if (m.role === 'bomber') { if (d3 < 2.6) { m.st = 'fuse'; m.t = 1.3; sim.emit('fuse', { id: m.id, x: r1(m.x), y: r1(m.y), z: r1(m.z) }) } }
      else { m.st = 'wind'; m.t = 0.45; sim.emit('attack', { id: m.id, kind: m.kind }) }
      walk(m, def, dt, 0, 0, 0)
      return
    }
    // К герою; после упора в стену — вбок.
    let wx = d > 0.2 ? dx / d : 0, wz = d > 0.2 ? dz / d : 0
    if (m.sideT > 0) { const sx = -wz * m.side, sz = wx * m.side; wx = wx * 0.3 + sx; wz = wz * 0.3 + sz; const l = Math.hypot(wx, wz) || 1; wx /= l; wz /= l }
    const near = d < reach * 0.72
    walk(m, def, dt, near ? 0 : wx, near ? 0 : wz, hunt ? def.speed : 0)
    if (near && d > 0.05) m.yaw = Math.atan2(-dx, -dz)
  }
  function stepAnimal(m, dt) {
    const H = sim.S.hero, def = defOf(m), W = sim.world
    if ((m.t -= dt) <= 0) {
      if (m.st === 'flee') m.st = 'idle'
      const go = sim.rnd() < 0.6, a = sim.rnd() * 6.283
      m.wx = go ? Math.cos(a) : 0; m.wz = go ? Math.sin(a) : 0; m.t = 1.5 + sim.rnd() * 3.5
    }
    let wx = m.wx, wz = m.wz, sp = def.speed
    if (m.st === 'flee') { const dx = m.x - H.x, dz = m.z - H.z, l = Math.hypot(dx, dz) || 1; wx = dx / l; wz = dz / l; sp = 3.6 }
    // Не идёт в воду и с обрыва.
    const ax = Math.floor(m.x + wx * 0.9), az = Math.floor(m.z + wz * 0.9), fy = Math.floor(m.y + 0.01)
    if ((wx || wz) && (W.liquid(ax, fy - 1, az) || W.liquid(ax, fy, az) || (!W.solid(ax, fy - 1, az) && !W.solid(ax, fy - 2, az) && !W.solid(ax, fy - 3, az)))) { m.wx = -m.wx; m.wz = -m.wz; wx = 0; wz = 0 }
    walk(m, def, dt, wx, wz, sp)
    if (Math.hypot(m.x - H.x, m.z - H.z) > 80) remove(m)
  }

  return {
    defOf, damage, explode, shock, add,
    reset() { uid = 1; spawnT = 3; if (sim.S && sim.world) fillAnimals(12) },
    clear() { sim.S.mobs = sim.S.mobs.filter((m) => !hostile(m)) },
    step(dt) {
      const S = sim.S
      // Ночь: пополнение до предела, растущего с номером ночи.
      if (S.phase === 'night' && ids.length && !S.lost && !S.won && (spawnT -= dt) <= 0) {
        spawnT = Math.max(1.8, 4.6 - S.day * 0.6)
        const cap = Math.min(MAX_HOSTILE, Math.round((1.5 + S.day * 1.5) * bal.mobs)), n = S.mobs.reduce((s, m) => s + (hostile(m) ? 1 : 0), 0)
        if (n < cap) { const d = pickDef(S.day), p = d && spot(13, 22, true); if (p) { const m = add(d, p[0], p[1] + (d.role === 'flyer' ? 3 : 0), p[2]); sim.emit('spawn', { id: m.id, kind: m.kind, role: m.role, x: r1(m.x), y: r1(m.y), z: r1(m.z) }) } }
      }
      for (const e of sim.events) if (e.type === 'dawn') { fillAnimals(18); break }
      for (const m of S.mobs.slice()) {
        if (m.hp <= 0) continue
        if (m.hurtT > 0) m.hurtT -= dt
        if (hostile(m)) {
          // Рассвет: ночные жители гибнут на свету за несколько секунд.
          if (S.phase !== 'night') { m.hp -= m.max * dt / (1.5 + (m.id % 5) * 0.7); if (m.hp <= 0) { kill(m, 'dawn'); continue } }
          stepHostile(m, dt)
        } else stepAnimal(m, dt)
      }
    },
    // Житель под прицелом: ближайший, чью коробку луч задевает ближе max.
    under(ox, oy, oz, d, max) {
      let best = null, bt = max
      for (const m of sim.S.mobs) {
        const w = HW * m.size + 0.12, t = rayBox(ox, oy, oz, d[0], d[1], d[2], m.x - w, m.y, m.z - w, m.x + w, m.y + HH * m.size * (m.role === 'flyer' ? 0.6 : 1), m.z + w)
        if (t >= 0 && t < bt) { bt = t; best = m }
      }
      return best
    },
    inCell(x, y, z) { for (const m of sim.S.mobs) { const w = HW * m.size; if (x + 1 > m.x - w && x < m.x + w && y + 1 > m.y && y < m.y + HH * m.size && z + 1 > m.z - w && z < m.z + w) return true } return false },
    // Ближайшие ночные жители для бота и снимка.
    near(n) {
      const H = sim.S.hero
      const W = sim.world, ey = H.y + EYE
      return sim.S.mobs.filter(hostile).map((m) => {
        const h = HH * m.size * (m.role === 'flyer' ? 0.6 : 1), dx = m.x - H.x, dy = m.y + h * 0.6 - ey, dz = m.z - H.z, l = Math.hypot(dx, dy, dz) || 1
        // vis: между глазами героя и жителем нет блоков.
        return { id: m.id, kind: m.kind, role: m.role, x: r1(m.x), y: r1(m.y), z: r1(m.z), h: r1(h), hp: Math.max(0, Math.round(m.hp)), st: m.st, d: r1(Math.hypot(m.x - H.x, m.y - H.y, m.z - H.z)), vis: l < 24 && !W.ray(H.x, ey, H.z, dx / l, dy / l, dz / l, l) ? 1 : 0 }
      }).sort((a, b) => a.d - b.d).slice(0, n)
    },
    hostile,
  }
}
