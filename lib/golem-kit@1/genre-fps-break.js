/*
 * genre-fps-break.js: шутер (genre-fps.js) бьётся кусками и хранит следы по форме (look3d-shatter.js, look3d-decal.js).
 *
 *   const brk = fpsBreak(L, T, sim, stage, { matOf, bloodOf })   // в genre-fps.js после сцены
 *   brk.feel(e)      // каждое событие боя: 'impact' 'hit' 'kill' 'explode' 'shot'
 *   brk.update(dt)   // каждый кадр: предметы, которых задели, бьются; новый бой (sim.reset) их возвращает
 *   brk.holes        // true: дыры от пуль рисует этот модуль (J.impact без плоского следа)
 *
 * Бочка взрывается кусками своей модели (металл или дерево по эпохе). У стен комнат стоят бьющиеся предметы
 * (T.level.props: 0 нет, 1 обычно, 2 чаще): ящички, кувшины, стеклянные витрины на тумбе; пуля проходит сквозь
 * них и бьёт по месту попадания, взрыв раскидывает, герой и враги разбивают на ходу. Следы: дыра от пули ложится
 * на стену, ящик, пол и потолок по форме (угол ящика, ступень), кровь брызгает на стену за врагом, гарь от
 * взрыва у стены ложится на стену и пол сразу. Реализм (style: 'real') оставляет свои дыры и кровь.
 * Телефон (качество low): предметов меньше, кусков меньше (пределы в look3d-shatter.js и look3d-decal.js).
 * Выключатели: ?gbreak=0 (без кусков и предметов, бочка как раньше), ?gdecal=0 (плоские следы как раньше).
 */
import { CS, WALL_H, CRATE_H, FLOOR, WALL, CRATE, DOOR, LOCK } from './genre-fps-level.js'
import { breakOn } from './look3d-shatter.js'
import { decalOn } from './look3d-decal.js'
import { carsOn } from './look3d-cars.js'

// Предметов на уровень по качеству (при level.props = 1).
export const PROPS = { high: 8, mid: 6, low: 4 }
const OUT_H = 12
// Предметы по эпохе: вид, форма для резчика, материал, размер (ширина, высота, глубина), детали модели.
const PROP = {
  crate: { shape: 'box', kind: 'wood', size: [0.7, 0.7, 0.7], parts: (c, d) => [['flat', c, [0.35, 0.35, 0.35], [0, 0.35, 0]], ['flat', d, [0.36, 0.04, 0.36], [0, 0.6, 0]], ['flat', d, [0.36, 0.04, 0.36], [0, 0.1, 0]]] },
  case: { shape: 'box', kind: 'metal', size: [0.8, 0.6, 0.6], parts: (c, d) => [['flat', c, [0.4, 0.3, 0.3], [0, 0.3, 0]], ['flat', d, [0.41, 0.03, 0.31], [0, 0.45, 0]]] },
  pot: { shape: 'cyl', kind: 'clay', size: [0.55, 0.84, 0.55], parts: (c, d) => [['cyl', c, [0.27, 0.37, 0.27], [0, 0.37, 0]], ['cyl', d, [0.18, 0.07, 0.18], [0, 0.78, 0]]] },
  glass: { shape: 'box', kind: 'glass', size: [0.9, 0.55, 0.45], base: 0.62 },
}
const ERA = {
  old: { list: ['pot', 'pot', 'crate'], crate: ['#9a6438', '#5a3a22'], pot: ['#c0703a', '#8a4a22'] },
  now: { list: ['crate', 'glass', 'crate'], crate: ['#b07a46', '#5a3a22'], base: '#3a3d44' },
  future: { list: ['case', 'glass'], case: ['#6b7385', '#ffb020'], base: '#2f3340' },
}

export function fpsBreak(L, T, sim, stage, o = {}) {
  const J = L.juice, THREE = L.THREE, lv = sim.level, RL = L.real
  const shatterOn = breakOn() && !!J.shatter, decalsOn = decalOn() && !!J.mark && !RL
  const api = { holes: decalsOn, props: [], feel() {}, update() {} }
  if (!shatterOn && !decalsOn) return api
  if (shatterOn) J.shatterer.warm()
  const { W, H, g } = lv, half = CS / 2
  const wx = (cx) => (cx - W / 2 + 0.5) * CS, wz = (cz) => (cz - H / 2 + 0.5) * CS
  const cellAt = (x, z) => { const cx = lv.cellX(x), cz = lv.cellZ(z); return cx < 0 || cz < 0 || cx >= W || cz >= H ? WALL : g[cz * W + cx] }
  // Клетки машин (их рисует genre-fps-stage.js вместо ящиков): следов ящика там нет.
  const carCells = new Set()
  if (lv.cars && lv.cars.length && carsOn(L.look)) for (const c of lv.cars.slice(0, L.quality === 'high' ? 5 : 3)) { carCells.add(c.z * W + c.x); carCells.add((c.hz ? c.z : c.z + 1) * W + (c.hz ? c.x + 1 : c.x)) }
  const solidAt = (x, y, z) => { const c = cellAt(x, z); if (c === WALL) return true; if (c !== CRATE || y > CRATE_H) return false; return !carCells.has(lv.cellZ(z) * W + lv.cellX(x)) }

  // ---------- следы: геометрия уровня для наклеек ----------
  let D = null, rampsIn = false
  if (decalsOn) {
    D = J.decals
    D.clear()
    D.plane(0)
    if (lv.roof) D.plane(WALL_H + 0.1, true)
    const wallH = lv.roof ? WALL_H + 0.1 : OUT_H, cr = half * 0.86
    for (let z = 0; z < H; z++) {
      for (let x = 0; x < W; x++) {
        if (g[z * W + x] !== WALL) continue
        let x1 = x
        while (x1 + 1 < W && g[z * W + x1 + 1] === WALL) x1++
        D.box((wx(x) + wx(x1)) / 2, 0, wz(z), (x1 - x + 1) * half, wallH, half)
        x = x1
      }
      for (let x = 0; x < W; x++) if (g[z * W + x] === CRATE && !carCells.has(z * W + x)) D.box(wx(x), 0, wz(z), cr, CRATE_H, cr)
    }
  }
  // Лестницы и пандусы рисуются только с настоящей геометрией (genre-fps-solid.js): следы на них после неё.
  const addRamps = () => {
    if (rampsIn || !D || !L.solid) return
    rampsIn = true
    for (const r of lv.ramps || []) D.ramp(wx(r.cx), 0, wz(r.cz), half * 0.86, CRATE_H, half, Math.atan2(r.dx, r.dz))
  }
  // Луч по сетке уровня до стены или ящика: точка перед ней и нормаль (или null).
  function wallHit(at, dir, far) {
    const d = new THREE.Vector3(...dir)
    if (d.lengthSq() < 1e-6) return null
    d.normalize()
    const p = new THREE.Vector3(...at), prev = p.clone()
    for (let s = 0; s < far; s += 0.08) {
      prev.copy(p); p.addScaledVector(d, 0.08)
      if (p.y <= 0.02) return { at: [p.x, 0, p.z], n: [0, 1, 0] }
      if (!solidAt(p.x, p.y, p.z)) continue
      if (cellAt(prev.x, prev.z) === CRATE && cellAt(p.x, p.z) === CRATE && prev.y > CRATE_H) return { at: [p.x, CRATE_H, p.z], n: [0, 1, 0] }
      const n = lv.cellX(prev.x) !== lv.cellX(p.x) ? [-Math.sign(d.x), 0, 0] : lv.cellZ(prev.z) !== lv.cellZ(p.z) ? [0, 0, -Math.sign(d.z)] : [-d.x, 0, -d.z]
      return { at: [prev.x, prev.y, prev.z], n }
    }
    return null
  }
  // Ближняя стена у точки взрыва (четыре стороны): гарь ложится на неё и на пол.
  function wallNear(x, z, far) {
    let best = null
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const h = wallHit([x, 0.7, z], [dx, 0, dz], far)
      if (h && h.n[1] === 0) { const d = Math.hypot(h.at[0] - x, h.at[2] - z); if (!best || d < best.d) best = { ...h, d } }
    }
    return best
  }
  let bloodT = 0
  function splat(at, dir, color, size) {
    if (!D || bloodT > 0) return
    const h = wallHit(at, [dir[0], dir[1] - 0.15, dir[2]], 3)
    if (!h) return
    bloodT = 0.12
    J.mark(h.at, h.n, 'blood', { size, color })
  }

  // ---------- бьющиеся предметы у стен ----------
  const props = api.props, glassMat = shatterOn ? new THREE.MeshLambertMaterial({ color: '#bfe3f2', transparent: true, opacity: 0.45, depthWrite: false }) : null
  if (shatterOn) placeProps()
  function placeProps() {
    const k = T.level.props === undefined ? 1 : +T.level.props || 0
    const want = Math.round((PROPS[L.quality] || PROPS.high) * k)
    if (!want) return
    const era = ERA[T.era === 'deep' ? 'future' : T.era] || ERA.now, R = rand((T.seed || 1) * 7919 + 13)
    // Занятые клетки: старт, ключ, выход, объект, босс, подборы, гарнизоны, места появления, лестницы, бочки.
    const busy = new Set(), add = (c) => { if (c) busy.add(c[1] * W + c[0]) }
    for (const c of [lv.start, lv.key, lv.exit, lv.obj, lv.bossAt, lv.home]) add(c)
    for (const p of lv.pickups || []) add(p.c)
    for (const p of lv.garrisons || []) add(p.c)
    for (const c of lv.spawns || []) add(c)
    for (const r of lv.ramps || []) add([r.cx, r.cz])
    for (const b of lv.barrels || []) add([lv.cellX(b[0]), lv.cellZ(b[1])])
    const st = lv.start || [-99, -99], pool = []
    for (let z = 1; z < H - 1; z++) for (let x = 1; x < W - 1; x++) {
      const i = z * W + x
      if (g[i] !== FLOOR || busy.has(i) || Math.abs(x - st[0]) + Math.abs(z - st[1]) < 4) continue
      const walls = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dz]) => g[(z + dz) * W + x + dx] === WALL)
      if (!walls.length || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => { const c = g[(z + dz) * W + x + dx]; return c === DOOR || c === LOCK })) continue
      pool.push([x, z, walls])
    }
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]] }
    const used = []
    for (const [x, z, walls] of pool) {
      if (props.length >= want) break
      if (used.some(([ux, uz]) => Math.abs(ux - x) + Math.abs(uz - z) < 4)) continue
      used.push([x, z])
      const [dx, dz] = walls[0], side = (R() - 0.5) * 0.9, type = era.list[Math.floor(R() * era.list.length)]
      const px = wx(x) + dx * 0.55 + (dx ? 0 : side), pz = wz(z) + dz * 0.55 + (dz ? 0 : side)
      props.push(makeProp(type, era, px, pz, Math.atan2(dx, dz)))
    }
  }
  function makeProp(type, era, x, z, a) {
    const P = PROP[type], [sw, sh, sd] = P.size, along = Math.abs(Math.sin(a)) > 0.5
    const p = { type, shape: P.shape, kind: P.kind, x, z, y0: P.base || 0, h: (P.base || 0) + sh, hw: (along ? sd : sw) / 2, hd: (along ? sw : sd) / 2, alive: true, obj: null, base: null }
    if (type === 'glass') {
      p.base = L.model([['flat', era.base || '#3a3d44', [p.hw + 0.04, P.base / 2, p.hd + 0.04], [0, P.base / 2, 0]]], { at: [x, 0, z] })
      p.obj = new THREE.Mesh(new THREE.BoxGeometry(p.hw * 2, sh, p.hd * 2), glassMat)
      p.obj.position.set(x, P.base + sh / 2, z)
      L.scene.add(p.obj)
      p.color = '#bfe3f2'
    } else {
      const [c, d] = era[type] || ERA.now.crate
      p.obj = L.model(P.parts(c, d), { at: [x, 0, z] })
      p.color = c
    }
    return p
  }
  function smash(p, at, dir, power) {
    if (!p.alive) return
    p.alive = false
    J.shatter(p.obj, at, { dir, kind: p.kind, shape: p.shape, color: p.color, power })
  }
  // Луч выстрела против коробок предметов (пуля летит дальше).
  function rayProps(o, to) {
    const d = [to[0] - o[0], to[1] - o[1], to[2] - o[2]], len = Math.hypot(...d)
    if (len < 1e-4) return
    const u = d.map((v) => v / len)
    for (const p of props) {
      if (!p.alive) continue
      const lo = [p.x - p.hw, p.y0, p.z - p.hd], hi = [p.x + p.hw, p.h, p.z + p.hd]
      let t0 = 0, t1 = len
      for (let k = 0; k < 3 && t0 <= t1; k++) {
        if (Math.abs(u[k]) < 1e-6) { if (o[k] < lo[k] || o[k] > hi[k]) t0 = t1 + 1; continue }
        let a = (lo[k] - o[k]) / u[k], b = (hi[k] - o[k]) / u[k]
        if (a > b) [a, b] = [b, a]
        t0 = Math.max(t0, a); t1 = Math.min(t1, b)
      }
      if (t0 <= t1) smash(p, [o[0] + u[0] * t0, o[1] + u[1] * t0, o[2] + u[2] * t0], u, 1)
    }
  }

  // ---------- бочки: куски модели при взрыве ----------
  const kegKind = T.era === 'old' ? 'wood' : 'metal', kegColor = T.era === 'old' ? '#8a5a34' : T.era === 'future' || T.era === 'deep' ? '#4a5168' : '#c8352a', broken = new Set()
  function kegBoom(x, z) {
    const S = sim.S
    S.barrels.forEach((b, i) => {
      if (b.alive || broken.has(i) || Math.hypot(b.x - x, b.z - z) > 0.6 || !stage.barrels[i]) return
      broken.add(i)
      J.shatter(stage.barrels[i], [b.x + 0.05, 0.55, b.z + 0.05], { dir: [0, 1, 0], kind: kegKind, shape: 'cyl', color: kegColor, power: 2.2 })
    })
  }

  let S0 = sim.S
  api.feel = (e) => {
    switch (e.type) {
      case 'impact': if (D) J.mark(e.at, e.n || [0, 1, 0], 'hole', { size: 0.24 }); break
      case 'hit': if (D && o.matOf && o.matOf(e.e) === 'flesh' && Math.random() < 0.35) splat(e.at, e.dir || [0, 0, 0], o.bloodOf ? o.bloodOf(e.e) : '#7a0f16', 0.6 + Math.random() * 0.4); break
      case 'kill': if (D && o.matOf && o.matOf(e.e) === 'flesh' && !e.quiet) { bloodT = 0; splat([e.e.x, 1, e.e.z], e.dir || [0, 0, 0], o.bloodOf ? o.bloodOf(e.e) : '#7a0f16', 1 + 0.4 * (e.e.size || 1)) } break
      case 'shot': if (props.length) { const Hh = sim.S.hero, eye = [Hh.x, sim.eye(), Hh.z]; for (const to of e.ends || [e.to]) if (to) rayProps(eye, to) } break
      case 'explode': {
        if (e.src === 'barrel' && shatterOn) kegBoom(e.x, e.z)
        for (const p of props) { const d = Math.hypot(p.x - e.x, p.z - e.z); if (p.alive && d < e.r + 0.3) smash(p, [p.x, (p.y0 + p.h) / 2, p.z], [(p.x - e.x) / (d || 1), 0.4, (p.z - e.z) / (d || 1)], 1.8) }
        if (D && e.src !== 'gun') { const w = wallNear(e.x, e.z, Math.min(2.2, e.r * 0.6)); if (w) J.mark([w.at[0], 0.45, w.at[2]], w.n, 'scorch', { size: Math.min(2.8, e.r * 0.75), alpha: 0.8 }) }
        break
      }
    }
  }
  api.update = (dt) => {
    bloodT -= dt
    addRamps()
    const S = sim.S
    // Новый бой: предметы и бочки целы, следы прежнего боя убраны.
    if (S !== S0) {
      S0 = S; broken.clear()
      for (const p of props) { p.alive = true; p.obj.visible = true }
      if (D) D.clear()
    }
    if (!props.length || !S) return
    const Hh = S.hero
    for (const p of props) {
      if (!p.alive) continue
      const hit = (b, r) => { const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz); if (d < r + Math.max(p.hw, p.hd)) smash(p, [p.x - dx * 0.3, (p.y0 + p.h) / 2, p.z - dz * 0.3], [dx / (d || 1), 0.3, dz / (d || 1)], 0.7) }
      if (Hh && Hh.y < p.h) hit(Hh, 0.32)
      for (const e of S.enemies) if (p.alive && e.y < p.h) hit(e, (e.r || 0.4) * 0.8)
    }
  }
  return api
}

function rand(seed) {
  let s = (seed >>> 0) || 1
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
