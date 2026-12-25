/*
 * genre-td-sim.js: бой движка «защита башнями» без three и DOM (одна симуляция на 3D и 2D вид, тесты на node).
 *
 *   const sim = createSim(T, { seed })
 *   sim.reset(seed); const events = sim.step(dt)      // dt реальные секунды, ускорение S.speed внутри
 *   sim.build(kind, x, y) | upgrade(uid) | sell(uid) | target(uid, mode) | callWave() | setSpeed(1 | 2)
 *   sim.check(kind, x, y) -> '' | 'noGold' | 'cantBuild' | 'occupied'; sim.towerAt(x, y); sim.snapshot()
 *   sim.focus(name, think) — перемотка до точки проверки (half, boss, last) с ботом think(snapshot, sim)
 *
 * События step: wave, cleared, spawn, kill, leak, build, upgrade, sell, shot, hit, chain, heal, split, boss,
 * bossDown, early, deny, won, lost. Координаты в клетках: x вправо, y вниз (центр клетки +0.5).
 */
import { TOWERS, ROLES, LEVELS, SELL_BACK, TARGETS, towerStats, upCost } from './genre-td-data.js'
import { buildMap, along, PLOT } from './genre-td-map.js'
import { waveOf, spawnPlan, preview, clearBonus } from './genre-td-waves.js'

const FIRST_WAIT = 25, NEXT_WAIT = 20, CLEAR_WAIT = 8, STEP = 0.04

export function createSim(T, o = {}) {
  const M = buildMap(T.map)
  const S = {}
  // Короткая дорога и развилки труднее для башен: здоровье врагов меньше (средняя длина пути к 30 клеткам).
  const lenAvg = M.paths.reduce((a, p) => a + p.len, 0) / M.paths.length
  const pathK = Math.pow(Math.min(1, Math.max(0.5, lenAvg / 30)), 0.8) * (M.paths.length > 1 ? 0.9 : 1)
  const waveCache = new Map()
  const wave = (w) => waveCache.get(w) || (waveCache.set(w, waveOf(T, w)), waveCache.get(w))
  let ev = [], uid = 1

  function reset(seed = 1) {
    Object.assign(S, {
      t: 0, seed, speed: 1, gold: T.gold, lives: T.lives, lives0: T.lives, wave: 0, N: T.waves, endless: T.endless,
      phase: 'prep', countdown: FIRST_WAIT, plan: [], planT: 0, enemies: [], towers: [], shots: [], kills: 0, leaks: 0,
      score: 0, won: false, lost: false, stars: 0, built: 0, upgrades: 0, alive: new Map(), early: 0, bossOn: null,
    })
    ev = []
    uid = 1
  }

  // ---------- волны ----------
  function startWave() {
    if (S.won || S.lost) return
    if (!S.endless && S.wave >= S.N) return
    S.wave++
    const W = wave(S.wave)
    S.plan = spawnPlan(W, M.paths.length)
    S.planT = 0
    S.phase = 'wave'
    S.alive.set(S.wave, 0)
    ev.push({ type: 'wave', n: S.wave, boss: W.boss })
  }
  function callWave() {
    if (S.won || S.lost) return 0
    if (S.phase === 'wave' || (!S.endless && S.wave >= S.N)) return 0
    const bonus = S.wave === 0 ? 0 : Math.round(S.countdown * 1.2)
    if (bonus) { S.gold += bonus; S.early += bonus; ev.push({ type: 'early', gold: bonus }) }
    startWave()
    return bonus
  }
  function spawn(id, path, d = 0, extra) {
    const def = T.enemies.find((e) => e.id === id) || T.enemies[0]
    const role = extra && extra.role || def.role, R = ROLES[role]
    const W = wave(Math.max(1, S.wave))
    const hp = R.hp * def.hp * W.hpK * pathK * (extra && extra.hpK || 1)
    const fly = !!R.fly
    const p = fly ? M.fly(path) : M.paths[path % M.paths.length]
    const e = {
      uid: uid++, id: def.id, def, role, hp, max: hp, speed: R.speed * def.speed * T.balance.speed, armor: R.armor || 0, fly, path: path % M.paths.length, p,
      d, x: 0, y: 0, dx: 1, dy: 0, seg: 1, lane: fly ? 0 : ((uid * 0.618) % 1 - 0.5) * 0.34, slow: 0, slowT: 0, poison: 0, poisonT: 0, healT: 0,
      wave: extra && extra.wave || S.wave, gold: Math.max(1, Math.round(R.gold * def.gold * W.goldK)), leak: R.leak, size: (R.size || 1) * def.size, dead: false,
    }
    place(e)
    S.enemies.push(e)
    S.alive.set(e.wave, (S.alive.get(e.wave) || 0) + 1)
    if (role === 'boss') { S.bossOn = e; ev.push({ type: 'boss', e }) }
    ev.push({ type: 'spawn', e })
    return e
  }
  function place(e) {
    along(e.p, e.d, e)
    e.x += -e.dy * e.lane; e.y += e.dx * e.lane
  }
  function gone(e) {
    e.dead = true
    const n = (S.alive.get(e.wave) || 1) - 1
    S.alive.set(e.wave, n)
    if (S.bossOn === e) S.bossOn = null
    if (n <= 0 && (e.wave < S.wave || !S.plan.length)) {
      S.alive.delete(e.wave)
      const g = clearBonus(e.wave)
      S.gold += g
      ev.push({ type: 'cleared', n: e.wave, gold: g })
    }
    if (!S.endless && S.wave >= S.N && !S.plan.length && !S.lost && S.enemies.every((x) => x.dead)) win()
  }
  function win() {
    if (S.won) return
    S.won = true; S.phase = 'done'
    const lost = S.lives0 - S.lives
    S.stars = lost === 0 ? 3 : lost <= Math.ceil(S.lives0 * 0.3) ? 2 : 1
    S.score = score()
    ev.push({ type: 'won', stars: S.stars })
  }
  function lose() {
    if (S.lost || S.won) return
    S.lost = true; S.phase = 'done'; S.score = score()
    ev.push({ type: 'lost' })
  }
  const score = () => S.kills * 10 + S.wave * 100 + S.lives * 25 + (S.won ? 500 : 0)

  // ---------- урон ----------
  function hurt(e, dmg, t, kind) {
    if (e.dead || dmg <= 0) return
    const st = t ? t.st : null
    const pierce = st && st.pierce
    const arm = pierce ? 0 : kind === 'cannon' ? e.armor / 2 : e.armor
    const d = Math.max(dmg * 0.25, dmg - arm)
    e.hp -= d
    if (t) t.dealt += d
    ev.push({ type: 'hit', e, dmg: d, kind })
    if (e.hp <= 0) kill(e, t)
  }
  function kill(e, t) {
    if (e.dead) return
    S.kills++
    S.gold += e.gold
    if (t) t.kills++
    ev.push({ type: 'kill', e, gold: e.gold, t })
    if (e.role === 'boss') ev.push({ type: 'bossDown', e })
    const R = ROLES[e.role]
    if (R.split) {
      for (let i = 0; i < R.split; i++) {
        const m = spawn(e.id, e.path, Math.max(0, e.d - 0.25 * i), { role: 'mini', hpK: 1, wave: e.wave })
        m.lane = (i - 0.5) * 0.3
      }
      ev.push({ type: 'split', e })
    }
    gone(e)
  }
  function slowAt(e, k, sec) { if (k >= e.slow || e.slowT < 0.2) { e.slow = k; e.slowT = sec } else e.slowT = Math.max(e.slowT, sec * 0.5) }
  function splash(x, y, r, dmg, t, kind, fn) {
    for (const e of S.enemies) if (!e.dead && (!e.fly || kind !== 'cannon') && Math.hypot(e.x - x, e.y - y) <= r) { if (fn) fn(e); hurt(e, dmg, t, kind) }
  }

  // ---------- башни ----------
  const cellOf = (x, y) => (x >= 0 && y >= 0 && x < M.W && y < M.H ? M.cell[x + y * M.W] : -1)
  const towerAt = (x, y) => S.towers.find((t) => t.x === x && t.y === y) || null
  const byUid = (u) => S.towers.find((t) => t.uid === u) || null
  const allowed = (kind) => T.towers.some((t) => t.id === kind)
  function check(kind, x, y) {
    if (cellOf(x, y) !== PLOT) return 'cantBuild'
    if (towerAt(x, y)) return 'occupied'
    if (!allowed(kind)) return 'cantBuild'
    if (S.gold < TOWERS[kind].cost) return 'noGold'
    return ''
  }
  function restat() {
    for (const t of S.towers) t.st = towerStats(t.kind, t.lv)
    for (const t of S.towers) {
      if (t.kind === 'support') continue
      let buff = 0, haste = 0
      for (const s of S.towers) if (s.kind === 'support' && Math.hypot(s.cx - t.cx, s.cy - t.cy) <= s.st.range + 0.01) { buff = Math.max(buff, s.st.buff); haste = Math.max(haste, s.st.haste) }
      t.buff = buff
      t.st = { ...t.st, dmg: t.st.dmg * (1 + buff), poison: t.st.poison * (1 + buff), rate: t.st.rate * (1 - haste) }
    }
  }
  function build(kind, x, y) {
    const why = check(kind, x, y)
    if (why) { ev.push({ type: 'deny', why, x, y }); return null }
    const c = TOWERS[kind].cost
    S.gold -= c
    const t = { uid: uid++, kind, lv: 1, x, y, cx: x + 0.5, cy: y + 0.5, cd: 0.3, mode: kind === 'sniper' ? 'strong' : 'first', spent: c, aim: -Math.PI / 2, kills: 0, dealt: 0, buff: 0, st: null, fired: 0 }
    S.towers.push(t)
    S.built++
    restat()
    ev.push({ type: 'build', t })
    return t
  }
  function upgrade(u) {
    const t = byUid(u)
    if (!t) return false
    const c = upCost(t.kind, t.lv)
    if (c == null) { ev.push({ type: 'deny', why: 'max', x: t.x, y: t.y }); return false }
    if (S.gold < c) { ev.push({ type: 'deny', why: 'noGold', x: t.x, y: t.y }); return false }
    S.gold -= c; t.spent += c; t.lv++
    S.upgrades++
    restat()
    ev.push({ type: 'upgrade', t })
    return true
  }
  function sell(u) {
    const t = byUid(u)
    if (!t) return 0
    const g = Math.round(t.spent * SELL_BACK)
    S.gold += g
    S.towers.splice(S.towers.indexOf(t), 1)
    restat()
    ev.push({ type: 'sell', t, gold: g })
    return g
  }
  function target(u, mode) {
    const t = byUid(u)
    if (!t || !TARGETS.includes(mode)) return false
    t.mode = mode
    return true
  }
  const remain = (e) => e.p.len - e.d
  function choose(t) {
    let best = null, bv = Infinity
    const r = t.st.range
    for (const e of S.enemies) {
      if (e.dead || (e.fly && !t.st.air) || e.d < 0.2) continue
      const dist = Math.hypot(e.x - t.cx, e.y - t.cy)
      if (dist > r) continue
      const v = t.mode === 'last' ? -remain(e) : t.mode === 'strong' ? -e.hp : t.mode === 'near' ? dist : remain(e)
      if (v < bv) { bv = v; best = e }
    }
    return best
  }
  function fire(t, e) {
    const st = t.st
    t.aim = Math.atan2(e.y - t.cy, e.x - t.cx)
    t.fired = S.t
    ev.push({ type: 'shot', t, e, kind: st.shot })
    if (st.shot === 'beam') { hurt(e, st.dmg, t, t.kind); return }
    if (st.shot === 'arc') {
      const hit = [e], pts = [[t.cx, t.cy], [e.x, e.y]]
      let cur = e, dmg = st.dmg
      hurt(e, dmg, t, 'tesla')
      for (let k = 1; k < st.chain; k++) {
        let nx = null, nd = 1.7
        for (const o of S.enemies) { if (o.dead || hit.includes(o)) continue; const d = Math.hypot(o.x - cur.x, o.y - cur.y); if (d < nd) { nd = d; nx = o } }
        if (!nx) break
        dmg *= 0.8; hit.push(nx); pts.push([nx.x, nx.y]); hurt(nx, dmg, t, 'tesla'); cur = nx
      }
      ev.push({ type: 'chain', t, pts })
      return
    }
    S.shots.push({ uid: uid++, kind: st.shot, t, e, x: t.cx, y: t.cy, tx: e.x, ty: e.y, speed: st.speed, born: S.t })
  }
  function land(s) {
    const t = s.t, st = t.st
    if (s.kind === 'shell') splash(s.tx, s.ty, st.splash, st.dmg, t, 'cannon')
    else if (s.kind === 'ice') splash(s.tx, s.ty, st.splash, st.dmg, t, 'frost', (e) => slowAt(e, st.slow, st.slowFor))
    else if (s.kind === 'glob') { if (!s.e.dead) { s.e.poison = Math.max(s.e.poison, st.poison); s.e.poisonT = st.poisonFor; hurt(s.e, st.dmg, t, 'poison') } }
    else if (!s.e.dead) hurt(s.e, st.dmg, t, t.kind)
    ev.push({ type: 'land', s })
  }

  // ---------- шаг ----------
  function tick(dt) {
    S.t += dt
    if (S.phase === 'prep' || S.phase === 'gap') {
      S.countdown -= dt
      if (S.countdown <= 0) startWave()
    }
    if (S.phase === 'wave') {
      S.planT += dt
      while (S.plan.length && S.plan[0].t <= S.planT) { const p = S.plan.shift(); spawn(p.id, p.path) }
      if (!S.plan.length) {
        if (!S.endless && S.wave >= S.N) S.phase = 'last'
        else { S.phase = 'gap'; S.countdown = NEXT_WAIT }
      }
    }
    if (S.phase === 'gap' && !S.enemies.length && S.countdown > CLEAR_WAIT) S.countdown = CLEAR_WAIT
    // Враги: движение, замедление, яд, лечение, прорыв.
    for (const e of S.enemies) {
      if (e.dead) continue
      if (e.slowT > 0) { e.slowT -= dt; if (e.slowT <= 0) e.slow = 0 }
      if (e.poisonT > 0) { e.poisonT -= dt; e.hp -= e.poison * dt; if (e.hp <= 0) { kill(e, null); continue } }
      const R = ROLES[e.role]
      if (R.heal) {
        e.healT -= dt
        if (e.healT <= 0) {
          e.healT = 1
          let n = 0
          for (const o of S.enemies) if (!o.dead && o !== e && o.hp < o.max && Math.hypot(o.x - e.x, o.y - e.y) <= R.healR) { o.hp = Math.min(o.max, o.hp + R.heal * wave(Math.max(1, e.wave)).hpK); n++ }
          if (n) ev.push({ type: 'heal', e, n })
        }
      }
      e.d += e.speed * (1 - e.slow) * dt
      if (e.d >= e.p.len) {
        S.lives = Math.max(0, S.lives - e.leak)
        S.leaks += e.leak
        ev.push({ type: 'leak', e, lives: S.lives })
        gone(e)
        if (S.lives <= 0 || T.perfect) { lose(); return }
        continue
      }
      place(e)
    }
    // Снаряды: летят к цели (за погибшей — в её последнюю точку).
    for (const s of S.shots) {
      if (!s.e.dead) { s.tx = s.e.x; s.ty = s.e.y }
      const dx = s.tx - s.x, dy = s.ty - s.y, d = Math.hypot(dx, dy), v = s.speed * dt
      if (d <= v) { s.x = s.tx; s.y = s.ty; s.done = true; land(s) } else { s.x += dx / d * v; s.y += dy / d * v }
    }
    if (S.shots.length) S.shots = S.shots.filter((s) => !s.done)
    // Башни.
    for (const t of S.towers) {
      if (!t.st.rate) continue
      t.cd -= dt
      if (t.cd > 0) continue
      const e = choose(t)
      if (!e) { t.cd = 0.05; continue }
      t.cd = t.st.rate
      fire(t, e)
    }
    if (S.enemies.some((e) => e.dead)) S.enemies = S.enemies.filter((e) => !e.dead)
  }
  // События с прошлого шага (постройка, улучшение, продажа между кадрами) и этого шага.
  function step(dt) {
    let left = S.won || S.lost ? 0 : Math.max(0, Math.min(0.1, dt)) * S.speed
    while (left > 1e-6 && !S.won && !S.lost) { const h = Math.min(STEP, left); tick(h); left -= h }
    const out = ev
    ev = []
    return out
  }
  function setSpeed(k) { S.speed = k === 2 || k === 3 ? k : 1 }

  // ---------- для экрана, бота и своего кода ----------
  function nextWave() {
    if (!S.endless && S.wave >= S.N) return null
    const W = wave(S.wave + 1)
    return { n: S.wave + 1, boss: W.boss, list: preview(T, W) }
  }
  function snapshot() {
    return {
      t: Math.round(S.t * 10) / 10, phase: S.phase, wave: S.wave, waves: S.N, endless: S.endless, countdown: Math.round(S.countdown * 10) / 10,
      gold: S.gold, lives: S.lives, lives0: S.lives0, speed: S.speed, kills: S.kills, leaks: S.leaks, score: S.won || S.lost ? S.score : score(), won: S.won, lost: S.lost, stars: S.stars,
      early: S.phase !== 'wave' && !S.won && !S.lost && (S.endless || S.wave < S.N) ? (S.wave === 0 ? 0 : Math.round(S.countdown * 1.2)) : -1,
      next: nextWave(), boss: S.bossOn ? { name: S.bossOn.def.name, hp: Math.ceil(S.bossOn.hp), max: Math.ceil(S.bossOn.max) } : null,
      enemies: S.enemies.map((e) => ({ uid: e.uid, id: e.id, role: e.role, x: Math.round(e.x * 100) / 100, y: Math.round(e.y * 100) / 100, hp: Math.ceil(e.hp), max: Math.ceil(e.max), left: Math.round((e.p.len - e.d) * 10) / 10, fly: e.fly })),
      towers: S.towers.map((t) => ({ uid: t.uid, kind: t.kind, lv: t.lv, x: t.x, y: t.y, mode: t.mode, kills: t.kills, up: upCost(t.kind, t.lv), sell: Math.round(t.spent * SELL_BACK) })),
    }
  }
  // Перемотка без экрана до точки проверки: бот думает каждые 0,3 с игры.
  const FOCUS = { half: () => Math.max(1, Math.round(T.waves / 2)), boss: () => Math.max(1, T.waves - 1), last: () => Math.max(1, T.waves - 1) }
  function focus(name, think) {
    if (!FOCUS[name]) return false
    reset(S.seed || 1)
    const want = FOCUS[name]()
    let acc = 0
    const guard = { ...api, callWave: () => (S.wave >= want ? 0 : callWave()) }
    for (let i = 0; i < 200000 && !S.won && !S.lost; i++) {
      if (S.wave >= want && (S.phase === 'gap' || S.phase === 'prep')) break
      acc += 0.05
      // Последняя волна до точки: бот строит и улучшает, но новую волну раньше не зовёт.
      if (acc >= 0.3 && think) { acc = 0; think(snapshot(), guard) }
      step(0.05)
    }
    S.speed = 1
    if (S.phase === 'gap') S.countdown = Math.max(S.countdown, 6)
    return !S.won && !S.lost
  }
  const api = {
    T, M, S, reset, step, build, upgrade, sell, target, callWave, setSpeed, check, towerAt, byUid, snapshot, focus, nextWave,
    focusNames: Object.keys(FOCUS), cellOf, pathK, spawn: (id, path = 0) => spawn(id, path),
    // Свой код: урон всем, золото, жизни.
    act: {
      gold: (n) => { S.gold = Math.max(0, S.gold + Math.round(n)) },
      lives: (n) => { S.lives = Math.max(0, S.lives + Math.round(n)); if (S.lives <= 0) lose() },
      damageAll: (n) => { for (const e of S.enemies.slice()) hurt(e, n, null, 'magic') },
      slowAll: (k, sec) => { for (const e of S.enemies) slowAt(e, Math.min(0.8, k), sec) },
      win, lose, pushEvent: (e) => ev.push(e),
    },
    LEVELS,
  }
  reset(o.seed || 1)
  return api
}
