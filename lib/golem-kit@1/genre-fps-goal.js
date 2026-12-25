/*
 * genre-fps-goal.js: цель уровня движка genre-fps.js (T.objective) без three и DOM: кто где стоит и откуда
 * приходит, когда победа и поражение, куда держаться боту (anchor) и что показать на экране (snap).
 *   clear: гарнизоны комнат и босс в логове, победа, когда врагов нет; exit: ключ у громилы в дальней ветке,
 *   запертая дверь, выход за ней, после ключа подкрепления; survive: натиск растёт до конца отсчёта, босс на
 *   двух третях; defend: волны идут к объекту, в последней босс; boss: путь через комнаты и бой в логове.
 * Точки проверки (Golem.test.focus): danger (бой рядом, здоровья мало), half (полпути), boss (бой с боссом,
 * если он есть), last (последний отрезок).
 * C: ядро боя из genre-fps-sim.js (spawn, spawnBoss, win, supply, giveGuns, placeHero, quietAll, ...).
 */
import { UNLOCK } from './genre-fps-level.js'
import { isTeamGoal } from './genre-fps-theme.js'

export function focusNames(T) {
  // Командные цели (tdm, domination, capture): только danger и last, счёт ведёт genre-fps-team.js.
  if (isTeamGoal(T.objective.type) || T.objective.type === 'tac') return ['danger', 'last']
  return T.boss ? ['danger', 'half', 'boss', 'last'] : ['danger', 'half', 'last']
}

export function makeGoal(C, focus = '') {
  const { T, lv, Wd, B } = C, S = C.S, H = S.hero, type = T.objective.type
  const ids = Object.keys(T.mix)
  const d0 = Wd.field(lv.start[0], lv.start[1])
  let far = 1
  for (const v of d0) if (v > far) far = v
  const cellOf = (x, z) => [Wd.cellX(x), Wd.cellZ(z)]
  const fr = (x, z) => { const v = d0[Wd.cellZ(z) * lv.W + Wd.cellX(x)]; return v < 0 ? 1 : v / far }
  // Враг из смеси темы, открытый к доле уровня k.
  const pick = (k) => {
    const ok = ids.filter((id) => UNLOCK[T.enemies[id].role] <= k + 0.001)
    const list = ok.length ? ok : [ids[0]]
    let r = C.R() * list.reduce((s, id) => s + T.mix[id], 0)
    for (const id of list) if ((r -= T.mix[id]) <= 0) return id
    return list[0]
  }
  // Место появления: не на виду у героя и не ближе 12 м; иначе самое дальнее.
  const spawnAt = (from) => {
    const P = from || H, ok = lv.spawns.filter(([x, z]) => Math.hypot(Wd.wx(x) - P.x, Wd.wz(z) - P.z) > 12 && !C.visible(Wd.wx(x), Wd.wz(z)))
    if (ok.length) return ok[Math.floor(C.R() * ok.length)]
    return lv.spawns.slice().sort((a, b) => Math.hypot(Wd.wx(b[0]) - P.x, Wd.wz(b[1]) - P.z) - Math.hypot(Wd.wx(a[0]) - P.x, Wd.wz(a[1]) - P.z))[0]
  }
  // Клетка на пути к цели (x, z) в n клетках от неё (со стороны старта).
  const before = (x, z, n) => {
    const f = Wd.field(Wd.cellX(x), Wd.cellZ(z))
    let best = null, bd = 1e9
    for (let i = 0; i < f.length; i++) { if (f[i] < 0 || d0[i] < 0) continue; const dd = Math.abs(f[i] - n) * 3 + d0[i] * 0.1; if (dd < bd && lv.g[i] === 0) { bd = dd; best = [i % lv.W, Math.floor(i / lv.W)] } }
    return best || lv.start
  }
  const faceTo = (x, z) => Math.atan2(-(x - H.x), -(z - H.z))
  const putHero = (c, tx, tz) => { C.placeHero(c); H.yaw = faceTo(tx, tz) }
  const inLair = () => { if (!lv.lair) return false; const [cx, cz] = cellOf(H.x, H.z); return cx >= lv.lair[0] && cz >= lv.lair[1] && cx <= lv.lair[2] && cz <= lv.lair[3] }
  // Гарнизоны и босс из уровня.
  function garrison() {
    for (const q of lv.garrisons) C.spawn(q.id, q.c, { patrol: C.R() < 0.35, mini: !!q.keeper, keeper: !!q.keeper })
    if (lv.bossAt && (type === 'clear' || type === 'boss')) C.spawnBoss(lv.bossAt)
    if (type === 'exit' && T.boss && lv.key) { const p = Wd.near(Wd.wx(lv.key[0]) + 2.2, Wd.wz(lv.key[1])); C.spawnBoss({ x: p[0], z: p[1] }) }
  }
  // Бой рядом (danger): гарнизон побольше встревожен, герой в 7 м от него, здоровья 60 %.
  function danger() {
    let best = null, bn = 0
    for (const e of S.enemies) { if (e.boss) continue; const n = S.enemies.filter((o) => !o.boss && Math.hypot(o.x - e.x, o.z - e.z) < 7).length; if (n > bn) { bn = n; best = e } }
    if (!best) { for (let i = 0; i < 4; i++) { const sp = spawnAt(); C.spawn(pick(0.4), sp, { alert: true }) } best = S.enemies[0] }
    if (best) {
      const c = before(best.x, best.z, 4)
      putHero(c, best.x, best.z)
      for (const e of S.enemies) if (!e.boss && Math.hypot(e.x - best.x, e.z - best.z) < 9) C.alert(e, 'focus')
    }
    H.hp = Math.round(H.max * 0.6)
  }
  // Ближний враг по пути от героя (пересчёт раз в 15 запросов): за ним идёт бот, когда цель «добить всех».
  let anchorAt = null, anchorT = 0
  const nearestFoe = (skipBoss) => {
    if ((anchorT -= 1) <= 0 || !anchorAt || !S.enemies.includes(anchorAt)) {
      anchorT = 15
      const f = Wd.field(Wd.cellX(H.x), Wd.cellZ(H.z))
      let bd = 1e9
      anchorAt = null
      for (const e of S.enemies) { if (skipBoss && e.boss) continue; const v = f[Wd.cellZ(e.z) * lv.W + Wd.cellX(e.x)], dd = (v < 0 ? 999 : v) + (e.boss && !e.alert && S.enemies.length > 1 ? 40 : 0); if (dd < bd) { bd = dd; anchorAt = e } }
    }
    return anchorAt
  }
  // Убрать гарнизоны до доли пути k (точки half и last), ключевого громилу оставить.
  const clearUpTo = (k, keep) => C.quietAll((e) => !e.boss && !(keep && keep(e)) && fr(e.x, e.z) < k)

  let api
  if (type === 'clear' || type === 'boss') {
    garrison()
    const boss = () => S.boss
    if (focus === 'half') { clearUpTo(0.5); const c = before(...(boss() ? [boss().x, boss().z] : [Wd.wx(lv.start[0]), Wd.wz(lv.start[1])]), Math.round(far * 0.5)); putHero(c, Wd.wx(c[0]) + 1, Wd.wz(c[1])); C.giveGuns(2) }
    if (focus === 'danger') { C.giveGuns(2); danger() }
    if ((focus === 'boss' || focus === 'last') && boss()) {
      const b = boss(), keep = (e) => lv.lair && Wd.cellX(e.x) >= lv.lair[0] && Wd.cellZ(e.z) >= lv.lair[1] && Wd.cellX(e.x) <= lv.lair[2] && Wd.cellZ(e.z) <= lv.lair[3]
      C.quietAll((e) => !e.boss && !keep(e))
      putHero(before(b.x, b.z, 6), b.x, b.z)
      C.giveGuns(4)
      C.alert(b, 'focus')
      if (focus === 'last') { b.hp = Math.round(b.max * 0.3); C.quietAll((e) => !e.boss) }
    } else if (focus === 'last') {
      const left = S.enemies.slice().sort((a, b) => fr(b.x, b.z) - fr(a.x, a.z)).slice(0, 3)
      C.quietAll((e) => !left.includes(e))
      if (left[0]) putHero(before(left[0].x, left[0].z, 6), left[0].x, left[0].z)
      C.giveGuns(4)
    }
    const total = S.enemies.length
    api = {
      step(dt) {
        if (S.won || S.lost) return
        const b = boss()
        if (b && !b.alert && inLair()) C.alert(b, 'lair')
        if (type === 'clear' && !S.enemies.length) C.win()
      },
      bossDown() { if (type === 'boss') C.win(true) },
      anchor() {
        // Бой с боссом: держаться в 7 м; до него комнаты по пути зачищаются (иначе за героем хвост врагов).
        const b = boss()
        if (type === 'boss' && b && b.alert) return [b.x, b.z, 7]
        const e = nearestFoe(type === 'boss') || b
        return e ? [e.x, e.z, 2] : [H.x, H.z, 4]
      },
      snap: () => ({ left: S.enemies.length, total }),
    }
  } else if (type === 'exit') {
    garrison()
    const K = [Wd.wx(lv.key[0]), Wd.wz(lv.key[1])], X = [Wd.wx(lv.exit[0]), Wd.wz(lv.exit[1])]
    S.keyAt = K
    let budget = 0
    if (focus === 'half') { clearUpTo(0.45, (e) => e.keeper); const c = before(K[0], K[1], Math.round(far * 0.35)); putHero(c, K[0], K[1]); C.giveGuns(2) }
    if (focus === 'danger') { C.giveGuns(2); danger() }
    if (focus === 'boss' && S.boss) { C.quietAll((e) => !e.boss && !e.keeper); putHero(before(S.boss.x, S.boss.z, 6), S.boss.x, S.boss.z); C.alert(S.boss, 'focus'); C.giveGuns(4) }
    if (focus === 'last') {
      S.key = true
      C.quietAll((e) => e.keeper || e.boss || fr(e.x, e.z) < 2)
      const lock = lv.doors.find((d) => d.locked), c = lock ? before(Wd.wx(lock.cx), Wd.wz(lock.cz), 6) : before(X[0], X[1], 8)
      putHero(c, X[0], X[1]); C.giveGuns(4)
    }
    api = {
      step(dt) {
        if (S.won || S.lost) return
        if (!S.key && Math.hypot(H.x - K[0], H.z - K[1]) < 1.3 && H.y < 1.6) { S.key = true; C.emit('key', { x: K[0], z: K[1] }); for (const e of S.enemies) if (e.keeper) e.keeper = false }
        // После ключа: подкрепления по одному, пока живых меньше 6.
        if (S.key) {
          budget = Math.min(2, budget + 0.16 * B.count * dt)
          if (budget >= 1 && S.enemies.length < (C.touch ? 4 : 6)) { budget -= 1; C.spawn(pick(0.7), spawnAt(), { alert: true }) }
          if (Math.hypot(H.x - X[0], H.z - X[1]) < 1.6) C.win()
        }
      },
      anchor: () => (S.key ? [X[0], X[1], 0.5] : [K[0], K[1], 0.5]),
      snap: () => ({ key: S.key, left: S.enemies.length }),
    }
  } else if (type === 'survive') {
    const total = T.objective.time, bossAt = 0.62
    let t = focus === 'half' ? total / 2 : focus === 'boss' ? total * bossAt - 0.5 : focus === 'last' ? total - 20 : focus === 'danger' ? total * 0.3 : 0
    let budget = 0, rushed = total - t <= 15, bossed = t >= total * bossAt
    S.waves = 4; S.wave = Math.min(4, 1 + Math.floor(t / total * 4)); C.giveGuns(S.wave)
    if (focus === 'danger') { for (let i = 0; i < 5; i++) { const a = i * 1.25, p = Wd.near(H.x + Math.cos(a) * 9, H.z + Math.sin(a) * 9); C.spawn(pick(0.4), { x: p[0], z: p[1] }, { alert: true }) } H.hp = Math.round(H.max * 0.6) }
    // Точки boss и last: босс уже вышел (в last ранен).
    if ((focus === 'boss' || focus === 'last') && T.boss) { bossed = true; const b = C.spawnBoss(spawnAt(), { alert: true }); if (b) { b.hp = b.max = Math.round(b.max * 0.6); if (focus === 'last') b.hp = Math.round(b.max * 0.35) } }
    api = {
      step(dt) {
        if (S.won || S.lost) return
        t += dt
        const k = Math.min(1, t / total), st = Math.min(4, 1 + Math.floor(k * 4))
        if (st > S.wave) { S.wave = st; C.supply(st) }
        // Босс натиска не обязателен для победы: прочность 60 % (успеть одолеть до конца отсчёта).
        if (T.boss && !bossed && k >= bossAt) { bossed = true; const b = C.spawnBoss(spawnAt(), { alert: true }); if (b) b.hp = b.max = Math.round(b.max * 0.6) }
        if (!rushed && total - t <= 15) { rushed = true; C.emit('rush') }
        const cap = Math.round((4 + 7 * k) * (C.touch ? 0.75 : 1))
        budget = Math.min(2, budget + (0.4 + 0.8 * k + (rushed ? 0.25 : 0)) * B.count * dt)
        if (budget >= 1) { budget -= 1; if (S.enemies.length < cap) C.spawn(pick(k), spawnAt(), { alert: true }) }
        if (t >= total) C.win(true)
      },
      anchor: () => [Wd.wx(lv.home[0]), Wd.wz(lv.home[1]), 6],
      snap: () => ({ left: Math.round(Math.max(0, total - t) * 10) / 10, time: total }),
    }
  } else {
    // defend: волны к объекту, между волнами передышка и припасы, в последней волне босс.
    const n = T.objective.waves, O = C.setObj({ x: Wd.wx(lv.obj[0]), z: Wd.wz(lv.obj[1]), r: 1.1, hp: T.objective.hp })
    S.waves = n
    let wave = focus === 'half' ? Math.ceil(n / 2) - 1 : focus === 'boss' || focus === 'last' ? n - 1 : focus === 'danger' ? 1 : 0
    let left = 0, timer = focus ? 0.5 : 3, phase = 'rest', spawnT = 0
    C.giveGuns(1 + wave)
    const count = (i) => Math.round((5 + 3 * i) * B.count * (C.touch ? 0.8 : 1))
    function begin() {
      phase = 'wave'; left = Math.round(count(wave) * (wave === n - 1 && T.boss ? 0.6 : 1)); S.wave = wave + 1
      C.emit('wave', { n: wave + 1, m: n, boss: wave === n - 1 && !!T.boss })
      // Босс последней волны легче босса логова (70 %): рядом ещё и волна.
      if (wave === n - 1 && T.boss) { const b = C.spawnBoss(spawnAt(O), { alert: true }); if (b) { b.hp = b.max = Math.round(b.max * 0.7); if (focus === 'last') b.hp = Math.round(b.max * 0.35) } }
    }
    if (focus === 'boss' || focus === 'last' || focus === 'half') begin()
    if (focus === 'danger') { begin(); for (let i = 0; i < 4; i++) { const a = i * 1.6, p = Wd.near(O.x + Math.cos(a) * 6, O.z + Math.sin(a) * 6); C.spawn(pick(0.3), { x: p[0], z: p[1] }, { alert: true }); left-- } H.hp = Math.round(H.max * 0.6) }
    api = {
      step(dt) {
        if (S.won || S.lost) return
        if (phase === 'rest') { if ((timer -= dt) <= 0) begin(); return }
        if (left > 0 && (spawnT -= dt) <= 0 && S.enemies.length < (C.touch ? 8 : 11)) { spawnT = 1.1; left--; C.spawn(pick(wave / Math.max(1, n - 1)), spawnAt(O), { alert: true }) }
        if (left <= 0 && !S.enemies.length) {
          if (wave >= n - 1) { C.win(); return }
          C.emit('cleared', { n: wave + 1 })
          wave++; phase = 'rest'; timer = 5
          C.supply(Math.min(4, wave + 1), { x: O.x + 2.2, z: O.z })
        }
      },
      // Волна вся вышла, а кто-то засел вдали: добить (иначе волна не кончится).
      anchor: () => { if (phase === 'wave' && left <= 0 && S.enemies.length && S.enemies.length <= 4) { const e = nearestFoe(); if (e) return [e.x, e.z, 2] } return [O.x, O.z, 4.5] },
      snap: () => ({ wave: S.wave, waves: n, left: left + S.enemies.length, phase }),
    }
  }
  return api
}
