/*
 * genre-topdown-goal.js: цель уровня движка genre-topdown.js (T.objective) без three и DOM: кто и откуда
 * выходит, когда победа и поражение, куда держаться боту (anchor) и что показать на экране (snap).
 *   waves: волны M.waves с событиями и босс; defend: те же волны, враги идут к объекту; bossrush: волна на
 *   каждого босса; survive: натиск растёт до конца отсчёта; escort: груз едет по пути, пока герой рядом и нет
 *   врагов; exit: зоны с гарнизонами, ключ или рычаг открывает дверь к выходу.
 * C: ядро боя из genre-topdown-sim.js (spawn, spawnBoss, supply, event, win, setObj, openDoor, gate, ...).
 * Сеть: «рядом с грузом», «у ключа», «у выхода» считает любой живой герой (C.near), зона выхода по самому
 * дальнему (C.front); save() отдаёт место цели в снимок, makeGoal(C, '', res) продолжает с него у нового хозяина.
 */
import { waveList } from './genre-topdown-theme.js'
import { boxDist } from './genre-topdown-arena.js'
import { cityGoal } from './genre-topdown-city-goal.js'

// С какой доли уровня роль входит в натиск без волн и сколько её живёт разом.
const UNLOCK = { melee: 0, runner: 0.12, shooter: 0.25, bomber: 0.4, tank: 0.55 }
export const CAPS = { runner: 3, shooter: 4, bomber: 3, tank: 2 }

// Точки проверки цели (Golem.test.focus и &focus= стенда).
export function focusNames(T) {
  const g = T.objective.type
  // Город: с какого задания начать (m2, m3, ...).
  if (g === 'city') return T.objective.missions.slice(1).map((_, i) => 'm' + (i + 2))
  if (g === 'survive' || g === 'escort') return ['half', 'end']
  if (g === 'exit') return [...Array.from({ length: T.objective.zones - 1 }, (_, i) => 'zone' + (i + 2)), 'door']
  return waveList(T).map((w, i) => (g === 'bossrush' ? 'boss' + (i + 1) : w.boss ? 'boss' : 'wave' + (i + 1))).filter((n) => n !== 'wave1' && n !== 'boss1')
}

// res: save() цели из снимка прежнего хозяина (сеть), иначе null.
export function makeGoal(C, focus = '', res = null) {
  const g = C.T.objective.type
  return (g === 'survive' ? survive : g === 'escort' ? escort : g === 'exit' ? exit : g === 'city' ? cityGoal : waves)(C, focus, res && typeof res === 'object' ? res : null)
}
const fin = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d)
const r2 = (v) => Math.round(v * 100) / 100

// Враг из смеси темы: роль открыта к доле уровня k и не упёрлась в свой предел.
function picker(C) {
  const ids = Object.keys(C.T.mix)
  return (k) => {
    const by = C.alive(), ok = ids.filter((id) => { const e = C.T.enemies[id]; return UNLOCK[e.role] <= k && !(CAPS[e.role] && (by[id] || 0) >= CAPS[e.role]) })
    const list = ok.length ? ok : ids.filter((id) => C.T.enemies[id].role === 'melee').concat(ids[0]).slice(0, 1)
    let r = C.R() * list.reduce((s, id) => s + C.T.mix[id], 0)
    for (const id of list) if ((r -= C.T.mix[id]) <= 0) return id
    return list[0]
  }
}
// Этапы целей без волн: оружие темы from выдаётся на этапе (1-4), с припасами.
const stageOf = (k) => Math.min(4, 1 + Math.floor(k * 4))

// ---------- волны: waves, defend, bossrush ----------
function waves(C, focus, res) {
  const { T, S, LAY, B } = C, list = waveList(T), rush = T.objective.type === 'bossrush'
  let base = !focus ? 0 : focus === 'boss' ? list.length - 1 : Math.max(0, Math.min(list.length - 1, parseInt(focus.replace(/\D/g, ''), 10) - 1 || 0))
  if (T.objective.type === 'defend') C.setObj({ kind: 'defend', x: LAY.obj[0], z: LAY.obj[1], r: 1.25, hp: T.objective.hp })
  // Продолжение (сеть): идущая волна с групп, что ещё не вышли, босс в бою остаётся тем же; передышка и
  // ожидание с остатка времени; уровень пройден (clear, evac, done): победа на первом шаге.
  let seq = list.slice(base), first = base ? 1 : 2.5, quiet = false, keepBoss = false, done = false
  if (res) {
    const i = Math.max(-1, Math.min(list.length - 1, Math.round(fin(res.i, -1)))), t = Math.max(0, fin(res.t, 0))
    if (S.obj && fin(res.oh, -1) > 0) S.obj.hp = Math.min(S.obj.max, res.oh)
    if (res.ph === 'wave' && i >= 0) {
      const w = list[i], cur = { ...w, groups: w.groups.filter((g) => g[0] > t).map((g) => [g[0] - t, g[1], g[2]]) }
      const bs = fin(res.bs, 3)
      if (w.boss && bs === 0) cur.boss = { ...w.boss, at: Math.max(0, w.boss.at - fin(res.bt, 0)) }
      else if (w.boss && bs < 3) { cur.boss = { ...w.boss, at: 0 }; keepBoss = true }
      else delete cur.boss
      base = i; seq = [cur, ...list.slice(i + 1)]; first = 0; quiet = true
    } else if (res.ph === 'wait' || res.ph === 'rest') { base = i + 1; seq = list.slice(base); first = Math.max(0.05, t) }
    else done = true
  }
  S.wave = quiet ? base + 1 : base; S.waves = list.length
  if (!res) C.giveGuns(base + 1)
  const caps = {}
  for (const e of Object.values(T.enemies)) if (CAPS[e.role]) caps[e.id] = C.touch ? Math.max(1, CAPS[e.role] - 1) : CAPS[e.role]
  const wv = C.M.waves({ waves: seq, first, rest: B.rest, early: 3, max: C.alive0, caps, clearWait: 2.2 })
  wv.on('wave', (w) => {
    S.wave = base + w.i + 1
    // Продолженная волна уже шла у прежнего хозяина: без заставки и без повтора события.
    if (quiet && w.i === 0) { quiet = false; return }
    C.emit('wave', { n: S.wave, m: list.length, boss: w.boss })
    const ev = !rush && T.waves[S.wave - 1] && T.waves[S.wave - 1].event
    if (ev) C.event(ev)
  })
  wv.on('spawn', (q) => C.spawn(q.kind))
  wv.on('boss', () => { if (keepBoss) { keepBoss = false; if (S.boss) return } C.spawnBoss(rush ? S.wave - 1 : T.bosses.length - 1) })
  wv.on('rest', (r) => { C.emit('rest', { n: base + r.i + 1 }); C.supply(base + r.next + 1) })
  wv.on('win', () => C.win())
  return {
    step(dt) { if (done) { done = false; C.win(); return } wv.update(dt, C.alive()) },
    bossDown() { wv.bossFall(); wv.bossDead() },
    anchor: () => (S.obj ? [S.obj.x, S.obj.z, 3.2] : [LAY.home[0], LAY.home[1], LAY.ring]),
    snap: () => ({ phase: wv.state().phase }),
    save() { const st = wv.state(); return { ph: st.phase, i: base + st.wave - 1, t: st.t, bt: st.clock, bs: ['wait', 'alive', 'falling', 'none'].indexOf(st.boss), oh: S.obj ? r2(S.obj.hp) : -1 } },
  }
}

// ---------- survive: продержаться N секунд, натиск растёт ----------
function survive(C, focus, res) {
  const { T, S, LAY, B } = C, total = T.objective.time, pick = picker(C)
  const evs = [[0.3, 'ambush'], [0.55, 'elite'], [0.8, 'brute']]
  let t = focus === 'half' ? total / 2 : focus === 'end' ? total - 20 : 0, budget = 0, rushed = false
  if (res) { t = Math.max(0, Math.min(total, fin(res.t, 0))); rushed = !!res.ru }
  let fired = res ? Math.max(0, Math.min(evs.length, Math.round(fin(res.f, 0)))) : evs.filter(([k]) => k * total <= t).length
  S.waves = 4; S.wave = stageOf(t / total); S.clock = t
  if (!res) C.giveGuns(S.wave)
  return {
    save: () => ({ t: r2(t), f: fired, ru: rushed ? 1 : 0 }),
    step(dt) {
      if (S.won || S.lost) return
      t += dt; S.clock = t
      const k = Math.min(1, t / total), st = stageOf(k)
      if (st > S.wave) { S.wave = st; C.supply(st) }
      while (fired < evs.length && t >= evs[fired][0] * total) C.event(evs[fired++][1])
      if (!rushed && total - t <= 15) { rushed = true; C.emit('rush') }
      const cap = Math.round(8 + (C.alive0 - 10) * Math.min(1, k * 1.2))
      budget = Math.min(2, budget + (0.6 + 1.3 * k + (rushed ? 0.4 : 0)) * B.count * dt)
      if (budget >= 1) { budget -= 1; if (S.enemies.length < cap) C.spawn(pick(k)) }
      if (t >= total) C.win(true)
    },
    anchor: () => [LAY.home[0], LAY.home[1], LAY.ring],
    snap: () => ({ left: Math.round(Math.max(0, total - t) * 10) / 10, time: total }),
  }
}

// ---------- escort: груз едет по пути, пока герой рядом и вокруг груза нет врагов ----------
function escort(C, focus, res) {
  const { T, S, LAY, B } = C, P = LAY.path, g = T.objective, pick = picker(C), seg = []
  let len = 0
  for (let i = 1; i < P.length; i++) { const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); seg.push(l); len += l }
  // Точка пути на расстоянии d от начала и курс участка.
  const at = (d) => {
    for (let i = 0; i < seg.length; i++) {
      if (d > seg[i] && i < seg.length - 1) { d -= seg[i]; continue }
      const u = Math.min(1, d / (seg[i] || 1)), a = P[i], b = P[i + 1]
      return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, Math.atan2(b[1] - a[1], b[0] - a[0])]
    }
    return [P[0][0], P[0][1], 0]
  }
  const O = C.setObj({ kind: 'cargo', x: P[0][0], z: P[0][1], r: 1.05, hp: g.hp })
  const place = () => { const p = at(O.prog); O.x = p[0]; O.z = p[1]; O.face = p[2] }
  O.prog = focus === 'half' ? len / 2 : focus === 'end' ? len * 0.85 : 0; O.len = len; O.moving = false
  if (res) { O.prog = Math.max(0, Math.min(len, fin(res.pr, 0))); if (fin(res.oh, -1) > 0) O.hp = Math.min(O.max, res.oh) }
  place()
  if (focus) { const p = at(Math.max(0, O.prog - 2.5)), q = C.nav.near(p[0] - Math.sin(O.face) * 1.8, p[1] + Math.cos(O.face) * 1.8); S.hero.x = q[0]; S.hero.z = q[1] }
  S.waves = 4; S.wave = stageOf(O.prog / len)
  if (!res) C.giveGuns(S.wave)
  const evs = [[0.35, 'ambush'], [0.7, 'brute']]
  let fired = res ? Math.max(0, Math.min(evs.length, Math.round(fin(res.f, 0)))) : evs.filter(([k]) => k * len <= O.prog).length, budget = 0
  return {
    save: () => ({ pr: r2(O.prog), oh: r2(O.hp), f: fired }),
    step(dt) {
      if (S.won || S.lost) return
      const near = !!C.near(O.x, O.z, 8.5)
      const foes = S.enemies.some((e) => Math.hypot(e.x - O.x, e.z - O.z) < 3.4 + e.r)
      const go = near && !foes
      if (go !== O.moving) { O.moving = go; C.emit('cargo', { moving: go, x: O.x, z: O.z, foes }) }
      if (go) { O.prog = Math.min(len, O.prog + g.speed * dt); place() }
      const k = O.prog / len, st = stageOf(k)
      if (st > S.wave) { S.wave = st; C.supply(st) }
      while (fired < evs.length && k >= evs[fired][0]) C.event(evs[fired++][1])
      // Натиск из ворот рядом с грузом, чаще впереди по пути.
      budget = Math.min(2, budget + (0.4 + 0.6 * k) * B.count * dt)
      if (budget >= 1) {
        budget -= 1
        if (S.enemies.length < Math.round(6 + 8 * k)) {
          const ahead = C.R() < 0.75
          const gt = C.gate((q) => { const d = Math.hypot(q.x - O.x, q.z - O.z); return d > 8 && d < 24 && (!ahead || q.x > O.x - 2) })
          C.spawn(pick(Math.max(0.3, k)), gt)
        }
      }
      if (O.prog >= len) C.win()
    },
    anchor: () => { const p = at(Math.min(len, O.prog + 1.5)); return [p[0], p[1], 2.6] },
    snap: () => ({ prog: Math.round(O.prog / len * 100) / 100, moving: O.moving }),
  }
}

// ---------- exit: зоны с гарнизонами; ключ несёт громила (или рычаг: держаться, пока дверь открывается), затем выход ----------
function exit(C, focus, res) {
  const { T, S, LAY, B } = C, n = LAY.n, pick = picker(C), E = LAY.exit, lever = T.objective.item === 'lever'
  const zoneOf = (x) => Math.max(0, Math.min(n - 1, Math.floor((x + LAY.w) / (2 * LAY.hs))))
  const seen = new Set(), es = Object.values(T.enemies), brute = (es.find((e) => e.role === 'tank') || es.find((e) => e.role === 'melee') || es[0]).id
  let budget = 0, lockT = 0, keeper = null
  S.key = false; S.zone = 0; S.waves = n; S.wave = 1; S.keyAt = LAY.key.slice(); S.pull = -1
  const put = (x, z) => { const p = C.nav.near(x, z); S.hero.x = p[0]; S.hero.z = p[1] }
  if (res) {
    // Продолжение (сеть): пройденные зоны, ключ, рычаг и ключник из снимка (враги уже на месте).
    S.key = !!res.ky; S.zone = Math.round(fin(res.zn, 0)); S.wave = Math.round(fin(res.w, 1)); S.pull = fin(res.pu, -1)
    if (Array.isArray(res.ka) && res.ka.length === 2) S.keyAt = res.ka.slice()
    for (let z = 0; z < n; z++) if (fin(res.sz, 0) & (1 << z)) seen.add(z)
    keeper = res.kp ? S.enemies.find((e) => e.id === res.kp) || null : null
  } else {
    if (focus === 'door') { S.key = true; C.openDoor(); put(LAY.door.x - 3, LAY.door.z) }
    else if (/^zone\d$/.test(focus)) { const z = Math.min(n - 1, +focus[4] - 1), lk = LAY.links[z - 1]; if (lk) put(lk[0] + 2.5, lk[1]) }
    if (!lever && !S.key) keeper = C.spawn(brute, LAY.key, { mini: true, idle: true })
    C.giveGuns(zoneOf(S.hero.x) + 1)
  }
  // Гарнизон зоны: стоит, пока герой не подойдёт; в последней зоне громила у выхода.
  function garrison(z) {
    const cx = -LAY.w + LAY.hs * (2 * z + 1), cnt = Math.round((5 + 3 * z) * B.count)
    for (let i = 0; i < cnt; i++) for (let tries = 0; tries < 12; tries++) {
      const p = C.nav.near(cx + (C.R() - 0.5) * LAY.hs * 1.7, (C.R() - 0.5) * LAY.d * 1.7)
      if (!C.far(p[0], p[1], 10) || zoneOf(p[0]) !== z) continue
      C.spawn(pick(0.3 + 0.25 * z), p, { idle: true })
      break
    }
  }
  const take = () => { S.key = true; S.pull = -1; C.openDoor(); C.emit('key', { x: S.keyAt[0], z: S.keyAt[1] }) }
  return {
    save: () => ({ ky: S.key ? 1 : 0, zn: S.zone, w: S.wave, ka: S.keyAt.map(r2), pu: r2(S.pull), sz: [...seen].reduce((m, z) => m | (1 << z), 0), kp: keeper ? keeper.id : 0 }),
    step(dt) {
      if (S.won || S.lost) return
      const z = zoneOf(C.front().x)
      if (!seen.has(z)) {
        seen.add(z); S.zone = z; S.wave = Math.max(S.wave, z + 1)
        if (z > 0) { C.emit('zone', { n: z + 1, m: n }); C.supply(z + 1) }
        garrison(z)
        if (z === n - 1) C.event('brute', [E[0] - 2, E[1]])
      }
      // Ключ над громилой, после его гибели на земле; рычаг: держаться 6 с, пока дверь открывается.
      if (keeper) { if (keeper.hp > 0) S.keyAt = [keeper.x, keeper.z]; else { S.keyAt = C.nav.near(keeper.x, keeper.z); keeper = null; C.emit('keyDrop', { x: S.keyAt[0], z: S.keyAt[1] }) } }
      const at = !!C.near(S.keyAt[0], S.keyAt[1], 1.5)
      if (!S.key && !keeper && !lever && at) take()
      if (!S.key && lever && S.pull < 0 && at) { S.pull = 6; C.emit('lever', { x: S.keyAt[0], z: S.keyAt[1] }); C.event('ambush') }
      if (S.pull > 0 && (S.pull -= dt) <= 0) take()
      lockT -= dt
      if (!S.key && LAY.door && lockT <= 0 && C.live().some((h) => boxDist(h.x, h.z, LAY.door) < 2.2)) { lockT = 4; C.emit('locked') }
      // Подкрепления из ворот этой и следующей зоны (за запертой дверью никого).
      budget = Math.min(2, budget + (0.25 + 0.12 * z + (S.pull > 0 ? 0.5 : 0)) * B.count * dt)
      if (budget >= 1) {
        budget -= 1
        if (S.enemies.length < 6 + 3 * z) {
          const gt = C.gate((q) => { const qz = zoneOf(q.x); return (qz === z || qz === z + 1) && (S.key || qz < n - 1) })
          if (gt) C.spawn(pick(0.3 + 0.25 * z), gt)
        }
      }
      if (S.key && C.near(E[0], E[1], 1.8)) C.win()
    },
    anchor: () => (S.key ? [E[0], E[1], 0.6] : keeper ? [S.keyAt[0], S.keyAt[1], 4] : S.pull > 0 ? [S.keyAt[0], S.keyAt[1], 3] : [S.keyAt[0], S.keyAt[1], 0.6]),
    snap: () => ({ key: S.key, zone: S.zone + 1, zones: n, keeper: !!keeper, pull: Math.round(S.pull * 10) / 10 }),
  }
}
