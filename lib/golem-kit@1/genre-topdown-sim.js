/*
 * genre-topdown-sim.js: бой движка genre-topdown.js без three и DOM.
 *
 *   const sim = createSim(T, Golem.mech, { touch })   // T: тема после normalizeTheme
 *   const events = sim.step(dt, inp)                   // inp: { mx, mz, aimX, aimZ, auto, fire, melee, dash, next, reload }
 *
 * Мир: x вправо, z к камере (вниз экрана); арена |x| < w, |z| < d со стенами и пропастями по виду арены
 * (genre-topdown-arena.js), за стенами враги идут по сетке обхода. Оружие M.guns (blocks.js), метрики баланса
 * M.balance.meter (mech.js), цель уровня genre-topdown-goal.js (волны, отсчёт, объект, груз, ключ и выход,
 * боссы подряд). Враги по ролям: melee (орда), runner (таран с замахом), shooter (держит дистанцию и стреляет),
 * bomber (фитиль и взрыв), tank (медленный громила); элита и громила-мини-босс из событий; босс с фазами и
 * приёмами темы (slam ring charge summon fan rain). В defend и escort враги идут к объекту (S.obj), а не к
 * герою. События кадра (shot, hit, kill, hurt, explode, ...) читает отклик (genre-topdown.js): картинка, звук
 * и тряска. Состояние для бота: snapshot().
 *
 * Сеть (тема с online, genre-topdown-net.js): героев несколько (S.heroes, S.hero среди них свой). Мир считает
 * хозяин: join/leave по игрокам комнаты, feed(map) ввод остальных на шаг, враг идёт к ближнему живому, выбывший
 * встаёт через RESPAWN с рядом с живым, поражение, когда выбыли все; restore(d) продолжает мир по снимку
 * прежнего хозяина. Одному: героев один, и бой тот же, что раньше.
 *
 * Толпа (genre-topdown-crowd.js на genre-steer.js): на ходу враг обходит соседей заранее, ближний бой занимает
 * места вокруг своего героя и окружает, кому места не хватило, ждёт на внешнем кольце; стрелки держат свою
 * дистанцию. Расталкивание после хода остаётся страховкой (только пары рядом). Шаг боя не длиннее 1/30 с: длинный
 * кадр делится на подшаги (события копятся в один список, разовые нажатия только в первом), быстрое тело (таран,
 * отдача) идёт частями не длиннее 0,3 м и не проскакивает стену. Новый хозяин сети раздаёт места заново.
 */
import { ROLE_STATS, BOSS_STATS } from './genre-topdown-theme.js'
import { arenaLayout, makeNav, rngOf, segBox } from './genre-topdown-arena.js'
import { makeGoal, focusNames } from './genre-topdown-goal.js'
import { subSteps, moveSteps } from './genre-steer.js'
import { makeHorde, hordeFields } from './genre-topdown-crowd.js'
import { beastHit } from './genre-bestiary.js'
import { makeCity } from './genre-topdown-city.js'

export { arenaLayout }
export const HERO_R = 0.45
export const RESPAWN = 5
const DASH = { dist: 4.6, time: 0.17, cd: 1.1 }
const ROLE_CODE = { melee: 0, runner: 1, shooter: 2, bomber: 3, tank: 4, boss: 5 }
export const ST_CODE = { move: 0, wind: 1, rest: 2, aim: 3, charge: 4, stun: 5, fuse: 6, slam: 7, volley: 8, fan: 9, idle: 10 }
// Где встаёт герой места n у старта (место 0 на самом старте).
const SEAT_AT = [[0, 0], [1.6, 0.9], [-1.6, 0.9], [0, 1.8]]
const down = (h) => h.down > 0
// Нажатия на один шаг: в подшаги длинного кадра идут только ход, прицел, удержанный огонь и в машине города ручник и педали.
const heldOf = (i) => ({ mx: i.mx, mz: i.mz, aimX: i.aimX, aimZ: i.aimZ, auto: i.auto, fire: i.fire, brake: i.brake, pedal: i.pedal })

// Луч (ox, oz) + t·(dx, dz) и круг: ближнее t > 0 или -1.
function rayCircle(ox, oz, dx, dz, cx, cz, r) {
  const fx = ox - cx, fz = oz - cz, b = fx * dx + fz * dz, c = fx * fx + fz * fz - r * r
  if (c < 0) return 0
  const h = b * b - c
  if (h < 0) return -1
  const t = -b - Math.sqrt(h)
  return t >= 0 ? t : -1
}

export function createSim(T, M, opt = {}) {
  const LAY = arenaLayout(T), B = T.balance, W = LAY.w, D = LAY.d, GOAL = T.objective.type
  const nav = makeNav(LAY), walls = LAY.blocks.length > 0
  const alive0 = Math.max(6, Math.round(B.alive * (opt.touch ? 0.7 : 1)))
  const names = focusNames(T)
  const ev = []
  const emit = (type, o) => { ev.push(Object.assign({ type }, o)) }
  let S = null, R = Math.random, guns = null, goal = null, bm = null, uid = 1, later = []
  // Свой герой в сети: id игрока и место n (переживают новый забег); ввод остальных героев на шаг (feed).
  let meId = 'solo', meN = 0, fed = null
  const fields = new Map()
  const solid = (b) => !(b.door && S.open)
  const defOf = (e) => (e.boss ? T.bosses[e.bi] : T.enemies[e.kind])
  const newHero = (x, z, id, n) => ({ id, n, x, z, vx: 0, vz: 0, hp: T.hero.hp, max: T.hero.hp, aim: -Math.PI / 2, inv: 0, dashT: 0, dashCd: 0, dx: 0, dz: -1, meleeCd: 0, moving: false, k: 1, down: 0, target: 0 })
  // Герой, за которым враг (в сети ближний живой, раз в 0,3 с), и ведущий герой (свой, если жив).
  const solo = () => S.heroes.length === 1
  function heroFor(e, dt) {
    if (solo()) return S.hero
    if (e.th && !down(e.th) && (e.thT = (e.thT || 0) - (dt || 0)) > 0 && S.heroes.includes(e.th)) return e.th
    let best = null, bd = Infinity
    for (const h of S.heroes) { if (down(h)) continue; const d = (h.x - e.x) ** 2 + (h.z - e.z) ** 2; if (d < bd) { bd = d; best = h } }
    e.th = best || S.hero; e.thT = 0.3
    return e.th
  }
  const lead = () => (solo() || !down(S.hero) ? S.hero : S.heroes.find((h) => !down(h)) || S.hero)
  // Точка места n у героя (x, z): место 0 сама точка.
  function seatSpot(x, z, n) {
    const o = SEAT_AT[(n | 0) % SEAT_AT.length]
    return o[0] || o[1] ? nav.near(x + o[0], z + o[1]) : [x, z]
  }

  // Поле обхода к точке (кэш по клетке): к герою, к объекту, к цели бота.
  function fieldTo(x, z) {
    const key = Math.floor(x + W) * 1000 + Math.floor(z + D)
    let f = fields.get(key)
    if (!f) { if (fields.size > 24) fields.clear(); f = nav.field(x, z); fields.set(key, f) }
    return f
  }
  // Путь отрезком свободен от стен и пропастей (запас pad).
  const clear = (ax, az, bx, bz, pad) => LAY.blocks.every((b) => !solid(b) || segBox(ax, az, bx, bz, b, pad) < 0)
  // Толпа: обход соседей, места вокруг героев, застрявшие (genre-topdown-crowd.js).
  const horde = makeHorde({ LAY, walls, clear, down, heroR: HERO_R, heroFor: (e) => heroFor(e), boomBarrel: (b, t) => boomBarrel(b, t), get S() { return S } })
  // Город (arena 'city'): машины, прохожие, розыск и места (genre-topdown-city.js); у прочих арен null.
  const city = LAY.city ? makeCity({ T, LAY, nav, emit, clear, HERO_R, touch: !!opt.touch, R: () => R(), get S() { return S }, uid: () => uid++, anchor: () => goal.anchor(), wayTo: (x, z) => wayTo(x, z), hurt: (d, x, z, h) => hurt(d, x, z, h), damage: (e, d, dx, dz, k) => damage(e, d, dx, dz, k), spawn: (k, at) => spawn(k, at), explode: (x, z, r, df, dh, src) => explode(x, z, r, df, dh, src), collide: (o, r) => collide(o, r), drop: (e) => { const i = S.enemies.indexOf(e); if (i >= 0) S.enemies.splice(i, 1) } }) : null

  // Оружие героя h; keep (снимок прежнего хозяина): { have: [id], cur, mag } выданные стволы и патроны в руках.
  function makeGuns(h, keep) {
    const defs = {}
    // Запас патронов не больше трёх стартовых: подборы не копят сотни.
    for (const g of T.weapons) {
      defs[g.id] = { ...g, auto: true, have: g.from <= 1, max: g.reserve === Infinity ? Infinity : g.reserve * 3 + g.mag }
      if (keep) { defs[g.id].have = g.from <= 1 || keep.have.includes(g.id); if (keep.cur === g.id && keep.mag >= 0) defs[g.id].loaded = keep.mag }
    }
    const a = M.guns({ guns: defs, start: keep && defs[keep.cur] && defs[keep.cur].have ? keep.cur : T.weapons[0] && T.weapons[0].id, swap: 0.3 })
    a.on('reload', (r) => emit('reload', { gun: r.name, time: r.time, h }))
    a.on('empty', () => emit('empty', { h }))
    a.on('swap', (s) => emit('swap', { gun: s.name, auto: s.auto, h }))
    return a
  }
  // Оружие этапов до stage (точка проверки): сразу в руках, с полной обоймой; у каждого героя.
  function giveGuns(stage) {
    for (const h of S.heroes) {
      for (const g of T.weapons) if (g.from > 1 && g.from <= stage) h.guns.give(g.id)
      if (stage > 1) h.guns.select(T.weapons.filter((g) => g.from <= stage).pop()?.id || T.weapons[0]?.id)
    }
  }

  // Ядро для цели уровня (genre-topdown-goal.js).
  const C = {
    T, LAY, nav, B, M, alive0, touch: !!opt.touch, emit,
    get S() { return S }, R: () => R(),
    // Живой герой ближе r к точке (одному: сам герой) и самый дальний по x (зоны выхода).
    near: (x, z, r) => S.heroes.find((h) => !down(h) && Math.hypot(h.x - x, h.z - z) < r) || null,
    front: () => (solo() ? S.hero : S.heroes.reduce((a, h) => (!down(h) && (down(a) || h.x > a.x) ? h : a), lead())),
    far: (x, z, r) => S.heroes.every((h) => down(h) || Math.hypot(h.x - x, h.z - z) >= r),
    live: () => S.heroes.filter((h) => !down(h)),
    alive: () => alive(), spawn: (k, at, mod) => spawn(k, at, mod), spawnBoss: (i) => spawnBoss(i), supply: (n) => supply(n), event: (k, at) => event(k, at), win: (p) => win(p), giveGuns: (n) => giveGuns(n),
    setObj(o) { S.obj = { ...o, max: o.hp }; return S.obj },
    openDoor() { if (!LAY.door || S.open) return; S.open = true; nav.build(true); fields.clear(); emit('door', { x: LAY.door.x, z: LAY.door.z }) },
    gate: (pred) => (LAY.gates.some(pred) ? gateFor(pred) : null), city,
  }

  function reset(seed, focus) {
    R = rngOf(seed || 1)
    uid = 1; later = []; ev.length = 0; horde.reset()
    if (S && S.open) nav.build(false)
    fields.clear()
    const at = seatSpot(LAY.start[0], LAY.start[1], meN)
    S = {
      t: 0, wave: 0, waves: 1, won: false, lost: false, why: '', score: 0, kills: 0, combo: 0, lastKill: -9, fired: 0, hits: 0, taken: 0, objTaken: 0,
      hero: newHero(at[0], at[1], meId, meN),
      enemies: [], shots: [], drops: [], barrels: LAY.barrels.map((b, i) => ({ ...b, i, alive: true })), boss: null, mini: null, target: null,
      obj: null, open: false, key: false, bossN: 0, clock: 0, zone: 0, focus: focus || '',
    }
    S.heroes = [S.hero]
    guns = S.hero.guns = makeGuns(S.hero)
    bm = M.balance.meter()
    if (city) city.reset()
    goal = makeGoal(C, focus)
  }

  // ---------- сеть: герои комнаты ----------
  // Новый герой места n рядом с ведущим, с теми же стволами, что у своего; 2 с неуязвим.
  function join(id, n) {
    if (!id || S.heroes.some((h) => h.id === id)) return null
    const L = lead(), p = seatSpot(L.x, L.z, n), h = newHero(p[0], p[1], id, n | 0)
    h.inv = 2; h.aim = L.aim
    h.guns = makeGuns(h, { have: guns.list, cur: guns.cur, mag: -1 })
    S.heroes.push(h)
    return h
  }
  function leave(id) {
    const i = S.heroes.findIndex((h) => h.id === id)
    if (i < 0 || S.heroes[i] === S.hero) return false
    S.heroes.splice(i, 1)
    return true
  }
  // Выбывший встаёт рядом с живым: 60 % здоровья, 2 с неуязвим.
  function revive(H) {
    const L = S.heroes.find((h) => h !== H && !down(h)) || H, p = seatSpot(L.x, L.z, H.n || 1)
    H.x = p[0]; H.z = p[1]; H.vx = H.vz = 0; H.dashT = 0
    H.down = 0; H.hp = Math.max(1, Math.round(H.max * 0.6)); H.inv = 2
    emit('revive', { h: H, x: H.x, z: H.z })
  }

  // ---------- враги ----------
  // Ворота подальше от героя (и по условию цели).
  function gateFor(pred) {
    const ok = pred ? LAY.gates.filter(pred) : LAY.gates, far = ok.filter((g) => S.heroes.every((H) => down(H) || Math.hypot(g.x - H.x, g.z - H.z) > 10))
    const pool = far.length ? far : ok.length ? ok : LAY.gates
    return pool[Math.floor(R() * pool.length)]
  }
  // at: ворота { x, z } или точка [x, z]; bi: номер босса (или -1).
  function enemyOf(kind, bi, at) {
    const boss = bi >= 0, k = boss ? T.bosses[bi] : T.enemies[kind], st = boss ? BOSS_STATS : ROLE_STATS[k.role]
    const hp = Math.round(k.hp * (boss ? B.bossHp : B.enemyHp))
    const g = at && !Array.isArray(at) ? at : gateFor(), inX = g.x === -W ? 1 : g.x === W ? -1 : 0, inZ = g.z === -D ? 1 : g.z === D ? -1 : 0
    const e = {
      id: uid++, kind: boss ? 'boss' : kind, role: boss ? 'boss' : k.role, boss, bi, x: g.x + inX * 0.6 + (inX ? 0 : (R() - 0.5) * 3), z: g.z + inZ * 0.6 + (inZ ? 0 : (R() - 0.5) * 3),
      vx: 0, vz: 0, kx: 0, kz: 0, hp, max: hp, speed: k.speed * B.enemySpeed * (0.92 + R() * 0.16), dmg: k.damage * B.enemyDamage,
      r: st.r * (boss ? k.size / BOSS_STATS.size : k.size || 1), hk: beastHit(k), size: k.size || 1, score: st.score, st: 'move', t: 0, cd: 1 + R() * 1.5, face: 0, lane: (R() - 0.5) * 2,
      lx: 0, lz: 0, hitDone: false, phase: 1, cv: 3, cs: 6, cc: 4, cdSlam: 0, cf: 2.5, cr: 4, d: 99, shot: k.shot, moves: boss ? k.moves : null,
      ...hordeFields(uid),
    }
    if (Array.isArray(at)) { e.x = at[0]; e.z = at[1] }
    e.sx = e.x; e.sz = e.z
    return e
  }
  // mod: elite (крепче, золотой), mini (громила-мини-босс), idle (гарнизон ждёт героя).
  function spawn(kind, at, mod) {
    if (!T.enemies[kind]) return null
    const e = enemyOf(kind, -1, at)
    if (mod && mod.elite) { e.elite = true; e.hp = e.max = Math.round(e.hp * 2); e.dmg *= 1.3; e.speed *= 1.12; e.r *= 1.15; e.size *= 1.15; e.score *= 3 }
    if (mod && mod.mini) { e.mini = true; e.hp = e.max = Math.max(600, Math.round(e.hp * 4)); e.dmg *= 1.4; e.r *= 1.45; e.size *= 1.5; e.score *= 8; S.mini = e }
    if (mod && mod.idle) e.idle = true
    S.enemies.push(e)
    emit('spawn', { e })
    return e
  }
  function spawnBoss(i) {
    const e = enemyOf('boss', Math.max(0, Math.min(T.bosses.length - 1, i)))
    S.enemies.push(e); S.boss = e; S.bossN = e.bi + 1
    bm.boss(e)
    emit('boss', { e, n: S.bossN, m: T.bosses.length })
  }
  const alive = () => { const by = {}; for (const e of S.enemies) if (!e.boss) by[e.kind] = (by[e.kind] || 0) + 1; return by }
  // События: засада сзади, отряд элиты, громила (мини-босс; at: где он ждёт).
  function event(kind, at) {
    const es = Object.values(T.enemies), by = (role) => es.find((e) => e.role === role) || null, H = lead()
    emit('event', { kind })
    if (kind === 'ambush') later.push({ t: 1.5, fn: () => {
      const back = H.aim + Math.PI, n = Math.round(3 + 2 * B.count)
      for (let i = 0; i < n; i++) {
        const a = back + (i - (n - 1) / 2) * 0.32, p = nav.near(H.x + Math.cos(a) * 9, H.z + Math.sin(a) * 9)
        if (Math.hypot(p[0] - H.x, p[1] - H.z) > 5) spawn((i % 3 === 0 && by('runner') ? by('runner') : by('melee') || es[0]).id, p)
      }
    } })
    else if (kind === 'elite') later.push({ t: 2, fn: () => { const e = by('shooter') || by('runner') || es[0]; for (let i = 0; i < 3; i++) spawn(e.id, null, { elite: true }) } })
    else later.push({ t: at ? 0 : 2.5, fn: () => spawn((by('tank') || by('melee') || es[0]).id, at || null, { mini: true, idle: !!at }) })
  }

  function damage(e, dmg, dx, dz, knock, acc) {
    if (e.hp <= 0) return
    e.hp -= dmg; e.idle = false
    bm.hit(e)
    if (!e.boss) { const k = e.role === 'tank' ? 0.3 : 1; e.kx += dx * knock * 5 * k; e.kz += dz * knock * 5 * k }
    if (e.role === 'runner' && e.st === 'aim' && dmg >= 25) { e.st = 'rest'; e.t = 0.6 }
    if (acc) { const a = acc.get(e); if (a) a.dmg += dmg; else acc.set(e, { dmg, dx, dz }) } else emit('hit', { e, dmg, dx, dz })
    if (e.hp <= 0) kill(e, dx, dz)
  }
  // quiet: без очков и добычи (свой взрыв, гибель вместе с боссом: purge, тогда и без взрыва).
  function kill(e, dx = 0, dz = 0, quiet, purge) {
    e.hp = 0
    const i = S.enemies.indexOf(e)
    if (i >= 0) S.enemies.splice(i, 1)
    if (S.mini === e) S.mini = null
    if (!quiet) {
      S.kills++
      S.combo = S.t - S.lastKill < 1.6 ? S.combo + 1 : 1
      S.lastKill = S.t
      S.score += e.score + Math.min(10, S.combo - 1) * 2
      if (S.combo >= 5 && S.combo % 5 === 0) emit('combo', { n: S.combo, x: e.x, z: e.z })
    }
    emit('kill', { e, dx, dz, quiet: !!quiet })
    bm.kill(e)
    if (e.role === 'bomber' && !purge) later.push({ t: 0.12, fn: () => explode(e.x, e.z, ROLE_STATS.bomber.blast, 70, e.dmg, 'bomber') })
    if (city && !purge) city.killed(e, quiet)
    if (e.boss) {
      S.boss = null
      S.shots.length = 0
      emit('bossDead', { e, n: e.bi + 1, m: T.bosses.length })
      for (const o of S.enemies.slice()) kill(o, o.x - e.x, o.z - e.z, true, true)
      if (goal.bossDown) goal.bossDown()
    } else if (!quiet) drop(e)
  }
  function drop(e) {
    const elite = e.role !== 'melee' || e.elite, k = B.drops * (elite ? 2.2 : 1) * (e.mini ? 6 : 1), r = R()
    if (r < 0.045 * k) S.drops.push({ id: uid++, kind: 'heal', x: e.x, z: e.z, life: 22 })
    else if (r < 0.12 * k && guns.list.some((g) => guns.defs[g].reserve !== Infinity)) S.drops.push({ id: uid++, kind: 'ammo', x: e.x, z: e.z, life: 22 })
  }
  // Припасы этапа: аптечка, патроны и оружие этапа рядом с героем.
  function supply(next) {
    const H = lead(), spot = (k) => {
      if (walls) { const p = nav.near(H.x + (k - 0.5) * 5, H.z - 2); return { x: p[0], z: p[1] } }
      return { x: Math.max(-W + 2, Math.min(W - 2, H.x * 0.4 + (k - 0.5) * 6)), z: Math.max(-D + 2, Math.min(D - 2, H.z * 0.4 - 2)) }
    }
    if (S.heroes.some((h) => h.hp < h.max)) S.drops.push({ id: uid++, kind: 'heal', ...spot(0), life: 999, supply: true })
    if (T.weapons.some((g) => g.reserve !== Infinity)) S.drops.push({ id: uid++, kind: 'ammo', ...spot(1), life: 999, supply: true })
    for (const g of T.weapons) if (g.from === next && !guns.list.includes(g.id)) S.drops.push({ id: uid++, kind: 'gun', gun: g.id, ...spot(0.5), life: 999, supply: true })
    emit('supply', { n: next })
  }
  function explode(x, z, r, dmgFoe, dmgHero, src) {
    emit('explode', { x, z, r, src })
    if (dmgFoe > 0) for (const e of S.enemies.slice()) { const d = Math.hypot(e.x - x, e.z - z); if (d < r + e.r) damage(e, dmgFoe * (1 - 0.5 * d / (r + e.r)), (e.x - x) / (d || 1), (e.z - z) / (d || 1), 1.5) }
    const O = S.obj
    if (dmgHero) for (const H of S.heroes) { const dh = Math.hypot(H.x - x, H.z - z); if (dh < r + HERO_R) hurt(dmgHero * (1 - 0.4 * dh / (r + HERO_R)), x, z, H) }
    if (dmgHero && O && src !== 'barrel' && src !== 'gun' && Math.hypot(O.x - x, O.z - z) < r + O.r) objHurt(dmgHero, x, z)
    for (const b of S.barrels) if (b.alive && Math.hypot(b.x - x, b.z - z) < r + 0.4) boomBarrel(b, 0.15)
    if (city) city.blast(x, z, r, dmgFoe, src)
  }
  function boomBarrel(b, delay) {
    if (!b.alive) return
    b.alive = false
    later.push({ t: delay, fn: () => explode(b.x, b.z, 3.2, 90, 24, 'barrel') })
  }
  // Урон герою H (свой по умолчанию). В сети выбывший встаёт через RESPAWN с; выбыли все: поражение.
  function hurt(dmg, x, z, H = S.hero) {
    if (H.dashT > 0 || H.inv > 0 || S.lost || S.won || down(H)) return false
    if (city && city.shield(H, dmg, x, z)) return true
    H.hp -= dmg; H.inv = 0.4; S.taken += dmg
    emit('hurt', { dmg, x, z, h: H })
    if (H.hp <= 0) {
      H.hp = 0
      if (city && city.wasted(H)) return true
      if (S.heroes.some((h) => h !== H && !down(h))) { H.down = RESPAWN; H.vx = H.vz = 0; H.dashT = 0; H.moving = false; bm.death(); emit('down', { h: H, x: H.x, z: H.z, time: RESPAWN }) }
      else { S.lost = true; S.why = 'hero'; bm.death(); bm.end(false); emit('lost', { score: S.score, why: 'hero' }) }
    }
    return true
  }
  // Урон объекту цели (защищаемое или груз, прочнее героя: 0,45 урона): разрушен, значит поражение.
  function objHurt(dmg, x, z) {
    const O = S.obj
    if (!O || O.hp <= 0 || S.lost || S.won) return false
    dmg *= 0.45; O.hp -= dmg; S.objTaken += dmg
    emit('objHit', { dmg, x, z })
    if (O.hp <= 0) { O.hp = 0; S.lost = true; S.why = 'obj'; bm.end(false); emit('objLost', { x: O.x, z: O.z }); emit('lost', { score: S.score, why: 'obj' }) }
    return true
  }
  const hit = (tg, dmg, x, z) => (tg === S.obj ? objHurt(dmg, x, z) : hurt(dmg, x, z, tg))
  // Победа: очки за здоровье героя (в сети среднее по героям) и объекта; purge: оставшиеся враги исчезают (конец отсчёта).
  function win(purge) {
    if (S.won || S.lost) return
    if (purge) for (const o of S.enemies.slice()) kill(o, 0, 0, true, true)
    S.won = true; S.score += Math.round(S.heroes.reduce((s, h) => s + h.hp, 0) / S.heroes.length) * 5 + (S.obj ? Math.round(S.obj.hp) * 2 : 0)
    emit('won', { score: S.score }); bm.end(true)
  }

  // ---------- герой: бег, рывок, оружие ----------
  function nearest(maxD, H = S.hero) {
    let best = null, bd = maxD
    for (const e of S.enemies) {
      // Взрывной и таран в замахе важнее: ближе на 3 м; босс на 2,5 м.
      const d = Math.hypot(e.x - H.x, e.z - H.z) - (e.st === 'fuse' || e.st === 'aim' || e.st === 'charge' ? 3 : 0) - (e.boss ? 2.5 : 0)
      if (d < bd && !blocked(H.x, H.z, e.x, e.z)) { bd = d; best = e }
    }
    return best
  }
  // Линия огня закрыта укрытием или стеной (пропасть не закрывает).
  function blocked(ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz) || 1
    for (const c of LAY.covers) { const t = rayCircle(ax, az, dx / d, dz / d, c.x, c.z, c.r * 0.8); if (t >= 0 && t < d) return true }
    return walls && LAY.blocks.some((b) => !b.low && solid(b) && segBox(ax, az, bx, bz, b, 0) >= 0)
  }
  function fire(H, g) {
    const acc = new Map()
    S.fired++
    let first = null
    for (let p = 0; p < g.pellets; p++) {
      const a = H.aim + (R() - 0.5) * 2 * g.spread, dx = Math.cos(a), dz = Math.sin(a)
      const ox = H.x + dx * 0.5, oz = H.z + dz * 0.5
      const hits = []
      for (const e of S.enemies) { const t = rayCircle(ox, oz, dx, dz, e.x, e.z, e.r * (e.hk || 1) * 1.15 + 0.12); if (t >= 0 && t < g.range) hits.push({ t, e }) }
      for (const b of S.barrels) if (b.alive) { const t = rayCircle(ox, oz, dx, dz, b.x, b.z, 0.55); if (t >= 0 && t < g.range) hits.push({ t, b }) }
      for (const c of LAY.covers) { const t = rayCircle(ox, oz, dx, dz, c.x, c.z, c.r); if (t >= 0 && t < g.range) hits.push({ t, c }) }
      if (walls) for (const b of LAY.blocks) if (!b.low && solid(b)) { const t = segBox(ox, oz, ox + dx * g.range, oz + dz * g.range, b, 0); if (t >= 0) hits.push({ t: t * g.range, c: b }) }
      if (city) city.rayHits(ox, oz, dx, dz, g.range, hits)
      hits.sort((u, v) => u.t - v.t)
      let far = g.range, pierce = g.pierce, hitAny = false
      for (const h of hits) {
        if (h.c) { far = h.t; if (h.on) h.on(g); break }
        if (h.b) { far = h.t; boomBarrel(h.b, 0.05); break }
        if (h.e.hp <= 0) continue
        hitAny = true
        if (g.blast) { far = h.t; break }
        damage(h.e, g.dmg, dx, dz, g.knock, acc)
        if (pierce-- <= 0) { far = h.t; break }
      }
      const to = [ox + dx * far, oz + dz * far]
      if (g.blast) later.push({ t: 0.04, fn: () => explode(to[0], to[1], g.blast, g.dmg, 0, 'gun') })
      if (hitAny) S.hits++
      if (!first) first = to
    }
    emit('shot', { gun: g.id, kind: g.shot, x: H.x, z: H.z, aim: H.aim, to: first, h: H })
    for (const [e, a] of acc) emit('hit', { e, dmg: a.dmg, dx: a.dx, dz: a.dz })
  }
  function swing(H) {
    const m = T.melee, acc = new Map(), half = (m.arc / 2) * Math.PI / 180
    H.meleeCd = 1 / m.rate
    for (const e of S.enemies.slice()) {
      const dx = e.x - H.x, dz = e.z - H.z, d = Math.hypot(dx, dz)
      if (d > m.range + e.r) continue
      let da = Math.atan2(dz, dx) - H.aim
      while (da > Math.PI) da -= Math.PI * 2
      while (da < -Math.PI) da += Math.PI * 2
      if (Math.abs(da) < half || d < e.r + HERO_R + 0.2) damage(e, m.dmg, dx / (d || 1), dz / (d || 1), m.knock, acc)
    }
    for (const b of S.barrels) if (b.alive && Math.hypot(b.x - H.x, b.z - H.z) < m.range) boomBarrel(b, 0.2)
    if (city) city.swing(H, m)
    emit('swing', { aim: H.aim, n: acc.size, h: H })
    for (const [e, a] of acc) emit('hit', { e, dmg: a.dmg, dx: a.dx, dz: a.dz, melee: true })
  }
  function stepHero(H, dt, inp) {
    const sp = T.hero.speed * H.k
    H.inv = Math.max(0, H.inv - dt); H.dashCd = Math.max(0, H.dashCd - dt); H.meleeCd = Math.max(0, H.meleeCd - dt)
    let mx = inp.mx || 0, mz = inp.mz || 0
    const m = Math.hypot(mx, mz)
    if (m > 1) { mx /= m; mz /= m }
    H.moving = m > 0.1
    if (H.moving) { H.dx = mx / (m || 1); H.dz = mz / (m || 1) }
    if (inp.dash && H.dashCd <= 0 && H.dashT <= 0) {
      H.dashT = DASH.time; H.dashCd = DASH.cd
      if (!H.moving) { H.dx = Math.cos(H.aim); H.dz = Math.sin(H.aim) }
      emit('dash', { x: H.x, z: H.z, dx: H.dx, dz: H.dz, h: H })
    }
    if (H.dashT > 0) { H.dashT -= dt; const v = DASH.dist / DASH.time; H.vx = H.dx * v; H.vz = H.dz * v } else {
      const k = Math.min(1, dt * 14)
      H.vx += (mx * sp - H.vx) * k; H.vz += (mz * sp - H.vz) * k
    }
    // Шагами не длиннее 0,35 м: рывок не проскакивает тонкую стену.
    const n = Math.max(1, Math.ceil(Math.hypot(H.vx, H.vz) * dt / 0.35))
    for (let i = 0; i < n; i++) { H.x += H.vx * dt / n; H.z += H.vz * dt / n; collide(H, HERO_R) }
    // Прицел: точка мыши или ближайший видимый враг.
    const t = inp.auto || inp.aimX === undefined ? nearest(20, H) : null
    H.target = t ? t.id : 0
    if (H === S.hero) S.target = H.target
    if (t) H.aim = Math.atan2(t.z - H.z, t.x - H.x)
    else if (inp.aimX !== undefined && !inp.auto) H.aim = Math.atan2(inp.aimZ - H.z, inp.aimX - H.x)
    else if (H.moving) H.aim = Math.atan2(H.dz, H.dx)
    // Огонь: стволы через M.guns; без стволов кнопка огня бьёт вблизи.
    const ranged = T.weapons.length > 0
    if (ranged) {
      const k = H.guns.update(dt, { fire: !!inp.fire && !S.lost, reload: !!inp.reload, next: inp.next || 0, slot: inp.slot })
      for (let i = 0; i < k; i++) fire(H, H.guns.def)
    }
    if (T.melee && H.meleeCd <= 0 && (inp.melee || (!ranged && inp.fire))) swing(H)
  }
  // Круг (x, z, r) не входит в укрытия, бочки, стены, объект цели и за край арены. true: упёрся в край или стену.
  function collide(o, r) {
    for (const c of LAY.covers) push(o, c.x, c.z, c.r + r)
    for (const b of S.barrels) if (b.alive) push(o, b.x, b.z, 0.5 + r)
    let hit = false
    if (walls) for (const b of LAY.blocks) if (solid(b) && pushBox(o, b, r)) hit = true
    if (S.obj && o !== S.obj && S.obj.hp > 0) push(o, S.obj.x, S.obj.z, S.obj.r + r)
    if (city && city.collide(o, r)) hit = true
    hit = hit || o.x < -W + r || o.x > W - r || o.z < -D + r || o.z > D - r
    o.x = Math.max(-W + r, Math.min(W - r, o.x)); o.z = Math.max(-D + r, Math.min(D - r, o.z))
    return hit
  }
  function push(o, x, z, rr) {
    const dx = o.x - x, dz = o.z - z
    // Сначала дёшево по квадрату: у города сотни укрытий, корень только у близких.
    if (dx >= rr || dx <= -rr || dz >= rr || dz <= -rr) return false
    const d = Math.hypot(dx, dz)
    if (d >= rr) return false
    const k = (rr - d) / (d || 1)
    o.x += (d ? dx : 1) * k; o.z += dz * k
    return true
  }
  function pushBox(o, b, r) {
    const px = Math.max(b.x - b.w, Math.min(b.x + b.w, o.x)), pz = Math.max(b.z - b.d, Math.min(b.z + b.d, o.z)), dx = o.x - px, dz = o.z - pz, d = Math.hypot(dx, dz)
    if (d >= r) return false
    if (d > 1e-6) { o.x += dx / d * (r - d); o.z += dz / d * (r - d); return true }
    // Центр внутри: наружу через ближнюю сторону.
    const ex = b.w - Math.abs(o.x - b.x), ez = b.d - Math.abs(o.z - b.z)
    if (ex < ez) o.x = b.x + (o.x < b.x ? -1 : 1) * (b.w + r); else o.z = b.z + (o.z < b.z ? -1 : 1) * (b.d + r)
    return true
  }

  // ---------- поведение врагов ----------
  // Кого бьёт враг: в defend объект (стрелки и босс бьют героя, если он близко), в escort тараны идут к грузу.
  function pickTarget(e, H) {
    const O = S.obj, dh = Math.hypot(H.x - e.x, H.z - e.z)
    if (GOAL === 'defend') return e.role === 'boss' ? (dh < 8 ? H : O) : e.role === 'shooter' ? (dh < 10 ? H : O) : dh < 5 ? H : O
    return e.role === 'shooter' || (e.role === 'melee' && dh < 6) || dh < 2.5 ? H : O
  }
  // Обход стен: прямо, если путь к цели чист; иначе шаг по полю расстояний (раз в 0,2 с).
  function route(e, tg, dt) {
    if ((e.wpT = (e.wpT || 0) - dt) > 0) return e.wp
    e.wpT = 0.2; e.wp = null
    if (clear(e.x, e.z, tg.x, tg.z, e.r * 0.9)) return null
    const p = nav.next(fieldTo(tg.x, tg.z), e.x, e.z, 3)
    if (p) { const dx = p[0] - e.x, dz = p[1] - e.z, l = Math.hypot(dx, dz); if (l > 0.05) e.wp = [dx / l, dz / l] }
    return e.wp
  }
  function think(e, dt) {
    const H = heroFor(e, dt), O = S.obj
    e.t -= dt; e.cd -= dt
    if (e.idle) { if (!e.calm && Math.hypot(H.x - e.x, H.z - e.z) < 10.5) e.idle = false; else { e.vx *= 0.8; e.vz *= 0.8; return } }
    if (O && O.hp > 0 && (e.tgT = (e.tgT || 0) - dt) <= 0) { e.tgT = 0.4; e.tg = pickTarget(e, H) }
    const tg = O && O.hp > 0 && e.tg === O ? O : H, tr = tg === H ? HERO_R : O.r
    const dx = tg.x - e.x, dz = tg.z - e.z, d = Math.hypot(dx, dz) || 0.01, ux = dx / d, uz = dz / d
    e.d = d
    const side = e.lane * Math.min(1, Math.max(0, (d - 2) / 6)) * 0.8
    let mx = ux - uz * side, mz = uz + ux * side, want = 1
    const ml = Math.hypot(mx, mz); mx /= ml; mz /= ml
    const wp = walls ? route(e, tg, dt) : null
    if (wp) { mx = wp[0]; mz = wp[1] }
    const st = e.role === 'boss' ? ROLE_STATS.tank : ROLE_STATS[e.role]
    const see = () => !blocked(e.x, e.z, tg.x, tg.z)
    const strike = (reach, mult) => { if (d < reach + tr) { hit(tg, e.dmg * mult, e.x, e.z); emit('strike', { e }) } }
    if (e.st === 'charge') {
      const v = e.role === 'boss' ? 14 : st.charge
      e.vx = e.lx * v; e.vz = e.lz * v
      if (!e.hitDone && d < e.r + tr + 0.3 && hit(tg, e.dmg * (e.boss ? 1.2 : 1), e.x, e.z)) { e.hitDone = true; if (tg === H) { H.vx += e.lx * 9; H.vz += e.lz * 9 } emit('strike', { e }) }
      if (e.t <= 0) { e.st = 'rest'; e.t = 0.9 }
      return
    }
    if (e.st === 'aim') {
      if (e.t > 0.22) { e.lx = ux; e.lz = uz }
      if (e.t <= 0) { e.st = 'charge'; e.t = (e.boss ? 11 : st.chargeDist) / (e.boss ? 14 : st.charge); e.hitDone = false; e.cd = 3 + R() * 1.5 }
      want = 0
    } else if (e.st === 'wind') {
      want = 0
      if (e.t <= 0) {
        if (e.role === 'shooter') { shoot(e, tg); e.st = 'move'; e.cd = st.every * (0.8 + R() * 0.4) }
        else { strike(e.boss ? 3 : (e.role === 'tank' ? 1.6 : ROLE_STATS.melee.reach) * 1.4 * (e.mini ? 1.5 : 1), 1); e.st = 'rest'; e.t = st.gap || 0.8 }
      }
    } else if (e.st === 'rest' || e.st === 'stun') {
      want = e.st === 'stun' ? 0 : 0.35
      if (e.t <= 0) e.st = 'move'
    } else if (e.st === 'fuse') {
      want = 0.3
      if (e.t <= 0) { kill(e, 0, 0, true); return }
    } else if (e.st === 'slam') {
      want = 0
      if (e.t <= 0) { emit('slam', { e, x: e.x, z: e.z, r: 3.8 }); areaHit(e, 3.8, e.dmg * 1.2); e.st = 'rest'; e.t = 0.8; e.cdSlam = 2.6 }
    } else if (e.st === 'volley') {
      want = 0
      if (e.t <= 0) { volley(e); e.st = 'rest'; e.t = 0.6; e.cv = 5 }
    } else if (e.st === 'fan') {
      want = 0
      if (e.t <= 0) { fan(e, tg); e.st = 'rest'; e.t = 0.5; e.cf = 4.4 - 0.6 * e.phase }
    } else if (e.role === 'boss') {
      e.cv -= dt; e.cs -= dt; e.cc -= dt; e.cdSlam -= dt; e.cf -= dt; e.cr -= dt
      const ph = e.hp / e.max > 0.66 ? 1 : e.hp / e.max > 0.33 ? 2 : 3
      if (ph !== e.phase) { e.phase = ph; e.cv = 1; e.cs = 0.5; e.cf = Math.min(e.cf, 1); emit('bossPhase', { e, phase: ph }) }
      want = 1 + 0.18 * (ph - 1)
      // Приёмы по фазам: в первой первый, во второй первые три, в третьей все.
      const can = (m) => { const i = e.moves.indexOf(m); return i >= 0 && (ph === 3 || i < (ph === 1 ? 1 : 3)) }
      if (can('slam') && d < 3.4 && e.cdSlam <= 0) { e.st = 'slam'; e.t = BOSS_STATS.windup; emit('telegraph', { e, kind: 'slam', r: 3.8, time: e.t }) }
      else if (!e.moves.includes('slam') && d < 2.4 + tr) { e.st = 'wind'; e.t = 0.5; emit('telegraph', { e, kind: 'swing', time: e.t }) }
      else if (can('ring') && e.cv <= 0) { e.st = 'volley'; e.t = 0.6; emit('telegraph', { e, kind: 'volley', time: 0.6 }) }
      else if (can('fan') && e.cf <= 0 && d < 16 && see()) { e.st = 'fan'; e.t = 0.55; emit('telegraph', { e, kind: 'aim', time: e.t }) }
      else if (can('rain') && e.cr <= 0) { e.cr = 6.5 - ph; rain(e, tg) }
      else if (can('charge') && e.cc <= 0 && d > 5 && (!walls || see())) { e.st = 'aim'; e.t = 0.8; e.cc = 6; emit('telegraph', { e, kind: 'charge', time: 0.8 }) }
      else if (can('summon') && e.cs <= 0) { e.cs = 10; for (let k = 0; k < 3; k++) { const a = k * 2.1 + R(); spawn(T.bosses[e.bi].minion, [e.x + Math.cos(a) * 2, e.z + Math.sin(a) * 2]) } emit('summon', { e }) }
    } else if (e.role === 'runner') {
      if (e.cd <= 0 && d < 8.5 && d > 2.6 && see()) { e.st = 'aim'; e.t = st.aim; emit('telegraph', { e, kind: 'charge', time: e.t }) }
      else if (d < st.reach + tr) { e.st = 'wind'; e.t = st.windup }
    } else if (e.role === 'shooter') {
      if (d > st.keep + 2 || wp) want = 1
      else if (d < st.keep - 3) want = -0.8
      else { mx = -uz * (e.lane < 0 ? -1 : 1); mz = ux * (e.lane < 0 ? -1 : 1); want = 0.55 }
      if (e.cd <= 0 && d < 17 && see()) { e.st = 'wind'; e.t = st.windup; emit('telegraph', { e, kind: 'aim', time: e.t }) }
    } else if (e.role === 'bomber') {
      if (d < 1.45 + tr) { e.st = 'fuse'; e.t = st.fuse; emit('telegraph', { e, kind: 'fuse', r: st.blast, time: e.t }) }
    } else if (d < st.reach * (e.mini ? 1.5 : 1) + tr) { e.st = 'wind'; e.t = st.windup; emit('telegraph', { e, kind: 'swing', time: e.t }) }
    // Толпа: своё место у героя (или кольцо ожидания), выход из затора, обход соседей заранее.
    const v = horde.move(e, tg, d, dx, dz, wp, mx, mz, want, dt), k = Math.min(1, dt * 8)
    e.vx += (v[0] - e.vx) * k; e.vz += (v[1] - e.vz) * k
  }
  // Удар по площади: герой и объект цели в круге.
  function areaHit(e, r, dmg) {
    const O = S.obj
    let n = 0
    for (const H of S.heroes) if (Math.hypot(H.x - e.x, H.z - e.z) < r + HERO_R && hurt(dmg, e.x, e.z, H)) n++
    if (O && Math.hypot(O.x - e.x, O.z - e.z) < r + O.r && objHurt(dmg, e.x, e.z)) n++
    if (n) emit('strike', { e })
  }
  function shoot(e, tg) {
    const st = ROLE_STATS.shooter, d = Math.hypot(tg.x - e.x, tg.z - e.z), lead = tg !== S.obj ? d / st.bullet * 0.5 : 0
    const tx = tg.x + (tg.vx || 0) * lead - e.x, tz = tg.z + (tg.vz || 0) * lead - e.z, l = Math.hypot(tx, tz) || 1
    addShot(e, tx / l * st.bullet, tz / l * st.bullet, e.dmg)
  }
  function volley(e) {
    const n = 10 + 4 * (e.phase - 1), off = R() * 6.28
    for (let i = 0; i < n; i++) { const a = off + (i / n) * Math.PI * 2; addShot(e, Math.cos(a) * 7, Math.sin(a) * 7, e.dmg * 0.6) }
    emit('volley', { e, n })
  }
  // Веер прицельных выстрелов босса.
  function fan(e, tg) {
    const n = 5 + 2 * (e.phase - 1), a0 = Math.atan2(tg.z - e.z, tg.x - e.x)
    for (let i = 0; i < n; i++) { const a = a0 + (i / (n - 1) - 0.5) * 0.9; addShot(e, Math.cos(a) * 9, Math.sin(a) * 9, e.dmg * 0.5) }
    emit('volley', { e, n })
  }
  // Дождь ударов: метки вокруг цели, через 1,1 с взрыв в каждой.
  function rain(e, tg) {
    const n = 2 + e.phase
    for (let i = 0; i < n; i++) {
      const a = R() * 6.28, rr = i ? 1.6 + R() * 3 : 0, m = { id: uid++, x: tg.x + Math.cos(a) * rr, z: tg.z + Math.sin(a) * rr, hp: 1, r: 1.7, st: 'rest' }
      emit('telegraph', { e: m, kind: 'rain', r: m.r, time: 1.1 })
      later.push({ t: 1.1, fn: () => { m.hp = 0; explode(m.x, m.z, m.r, 0, e.dmg * 0.9, 'rain') } })
    }
    emit('summon', { e })
  }
  function addShot(e, vx, vz, dmg) {
    const s = { id: uid++, x: e.x + vx * 0.08, z: e.z + vz * 0.08, vx, vz, dmg, life: 3, look: e.shot, boss: e.boss }
    S.shots.push(s)
    emit('enemyShot', { s, e })
  }
  function stepEnemies(dt) {
    const list = S.enemies
    horde.fill(list)
    horde.seats(dt)
    for (let i = list.length - 1; i >= 0; i--) { const e = list[i]; if (e.hp > 0) think(e, dt) }
    for (const e of list) {
      // Быстрое тело (таран, отдача взрыва) идёт частями: стена и укрытие держат на каждой, а не только в конце шага.
      const mvx = e.vx + e.kx, mvz = e.vz + e.kz, n = moveSteps(Math.hypot(mvx, mvz), dt), h = dt / n
      for (let i = 1; i < n; i++) { e.x += mvx * h; e.z += mvz * h; if (collide(e, e.r)) e.bump = true }
      e.x += mvx * h; e.z += mvz * h
      const kk = Math.exp(-dt * 9); e.kx *= kk; e.kz *= kk
      const tg = S.obj && e.tg === S.obj ? S.obj : heroFor(e)
      if (e.st !== 'charge') e.face = Math.atan2(tg.z - e.z, tg.x - e.x)
      else e.face = Math.atan2(e.lz, e.lx)
    }
    // Расталкивание (страховка: кто всё же сошёлся): соседи не стоят в одной точке, громилы и босс тяжелее.
    // Пары отбирает genre-steer.js: только те, что рядом (большую толпу по клеткам сетки).
    horde.fill(list)
    horde.pairs((i, j) => {
      const a = list[i], b = list[j], dx = b.x - a.x, dz = b.z - a.z, rr = (a.r + b.r) * 1.05, d2 = dx * dx + dz * dz
      if (d2 >= rr * rr) return
      const d = Math.sqrt(d2) || 0.01, o = (rr - d) / d, wa = a.boss ? 0.1 : b.boss ? 0.9 : 0.5
      a.x -= dx * o * wa; a.z -= dz * o * wa; b.x += dx * o * (1 - wa); b.z += dz * o * (1 - wa)
    })
    for (const e of list) {
      const wall = collide(e, e.r) || !!e.bump
      e.bump = false
      if (e.st === 'charge' && (wall || LAY.covers.some((c) => Math.hypot(e.x - c.x, e.z - c.z) < c.r + e.r + 0.05))) { e.st = 'stun'; e.t = 1.4; emit('stun', { e }) }
      for (const H of S.heroes) {
        if (down(H)) continue
        const dx = e.x - H.x, dz = e.z - H.z, d = Math.hypot(dx, dz), rr = e.r + HERO_R
        if (d < rr && H.dashT <= 0) { const o = (rr - d) / (d || 1), heavy = e.boss || e.role === 'tank' ? 0.7 : 0.15; e.x += dx * o * (1 - heavy); e.z += dz * o * (1 - heavy); H.x -= dx * o * heavy; H.z -= dz * o * heavy }
      }
    }
    for (const H of S.heroes) if (!down(H)) collide(H, HERO_R)
  }
  function stepShots(dt) {
    const O = S.obj
    for (let i = S.shots.length - 1; i >= 0; i--) {
      const s = S.shots[i]
      s.x += s.vx * dt; s.z += s.vz * dt; s.life -= dt
      let gone = s.life <= 0 || Math.abs(s.x) > W + 1 || Math.abs(s.z) > D + 1
      if (!gone && (LAY.covers.some((c) => Math.hypot(s.x - c.x, s.z - c.z) < c.r) || (walls && LAY.blocks.some((b) => !b.low && solid(b) && Math.abs(s.x - b.x) < b.w && Math.abs(s.z - b.z) < b.d)) || (city && city.stops(s)))) { gone = true; emit('blocked', { s }) }
      if (!gone) for (const H of S.heroes) if (!down(H) && Math.hypot(s.x - H.x, s.z - H.z) < HERO_R + 0.3) { gone = true; if (hurt(s.dmg, s.x - s.vx * 0.1, s.z - s.vz * 0.1, H)) emit('shotHit', { s }); break }
      if (!gone && O && O.hp > 0 && Math.hypot(s.x - O.x, s.z - O.z) < O.r + 0.2) { gone = true; objHurt(s.dmg, s.x, s.z) }
      if (gone) { S.shots.splice(i, 1); emit('shotGone', { s }) }
    }
  }
  function stepDrops(dt) {
    for (let i = S.drops.length - 1; i >= 0; i--) {
      const p = S.drops[i]
      p.life -= dt
      if (p.life <= 0) { S.drops.splice(i, 1); emit('dropGone', { p }); continue }
      const H = S.heroes.find((h) => !down(h) && Math.hypot(p.x - h.x, p.z - h.z) <= 1.4 && !(p.kind === 'heal' && h.hp >= h.max))
      if (!H) continue
      S.drops.splice(i, 1)
      take(p, H)
    }
  }
  // Подбор: аптечка и патроны во все стволы взявшему, ствол в руки всем героям.
  function take(p, H = S.hero) {
    if (p.kind === 'heal') H.hp = Math.min(H.max, H.hp + 35)
    if (p.kind === 'ammo') for (const g of H.guns.list) H.guns.add(g, H.guns.defs[g].mag * 2)
    if (p.kind === 'gun') for (const h of S.heroes) h.guns.give(p.gun)
    if (p.kind === 'cash' && city) city.take(p)
    emit('pickup', { p, h: H })
  }
  // Поражение не от урона (свой код: act.lose).
  function lose(why) {
    if (S.won || S.lost) return false
    S.lost = true; S.why = why || 'extra'
    bm.end(false)
    emit('lost', { score: S.score, why: S.why })
    return true
  }

  // Шаг боя: кадр длиннее 1/30 с делится на равные подшаги (бой на слабом телефоне и у хозяина сети тот же,
  // что на быстром). Ход, прицел и удержанный огонь идут во все подшаги; нажатия на один шаг только в первый.
  function step(dt, inp = {}) {
    ev.length = 0
    dt = Math.min(0.05, Math.max(0, dt || 0))
    const n = subSteps(dt), others = fed
    fed = null
    if (n === 1) { stepOnce(dt, inp, others); return ev }
    stepOnce(dt / n, inp, others)
    let rest = null
    if (others) { rest = {}; for (const id of Object.keys(others)) rest[id] = heldOf(others[id] || {}) }
    for (let i = 1; i < n; i++) stepOnce(dt / n, heldOf(inp), rest)
    return ev
  }
  function stepOnce(dt, inp, others) {
    S.t += dt
    for (let i = later.length - 1; i >= 0; i--) { const q = later[i]; q.t -= dt; if (q.t <= 0) { later.splice(i, 1); q.fn() } }
    // Герои: свой по inp, остальные по вводу из feed (нажатия на один шаг); выбывший ждёт своего срока.
    if (!S.lost) for (const H of S.heroes.slice()) {
      if (down(H)) { if ((H.down -= dt) <= 0) revive(H); continue }
      const hi = S.won ? {} : H === S.hero ? inp : (others && others[H.id]) || {}
      if (!(city && city.drive(H, dt, hi))) stepHero(H, dt, hi)
    }
    if (city && !S.lost) city.step(dt)
    stepEnemies(dt)
    stepShots(dt)
    if (!S.lost) stepDrops(dt)
    if (!S.lost) goal.step(dt)
    bm.update(dt)
  }

  // Куда идти к точке: прямо, если путь чист (стены и укрытия), иначе следующая точка обхода.
  function wayTo(x, z) {
    const H = S.hero, dx = x - H.x, dz = z - H.z, l = Math.hypot(dx, dz) || 1
    const open = LAY.covers.every((c) => { const t = rayCircle(H.x, H.z, dx / l, dz / l, c.x, c.z, c.r + HERO_R); return t < 0 || t > l })
    if (open && (!walls || clear(H.x, H.z, x, z, HERO_R))) return [x, z]
    return nav.next(fieldTo(x, z), H.x, H.z, 4) || [x, z]
  }
  // Состояние для бота и Golem.test.state: только числа и списки чисел.
  function snapshot() {
    const H = S.hero, r1 = (v) => Math.round(v * 10) / 10, by = (a, b) => a[2] - b[2]
    const foes = S.enemies.map((e) => [r1(e.x), r1(e.z), Math.round(Math.hypot(e.x - H.x, e.z - H.z) * 10) / 10, ROLE_CODE[e.role], ST_CODE[e.idle ? 'idle' : e.st] || 0, r1(e.r)]).sort(by).slice(0, 20).map((f) => [f[0], f[1], f[3], f[4], f[5]])
    const shots = S.shots.map((s) => [r1(s.x), r1(s.z), r1(s.vx), r1(s.vz), Math.hypot(s.x - H.x, s.z - H.z)]).sort((a, b) => a[4] - b[4]).slice(0, 14).map((s) => s.slice(0, 4))
    const g = guns.state(), b = S.boss, a = goal.anchor(), gs = goal.snap(), O = S.obj, go = wayTo(a[0], a[1])
    return {
      t: r1(S.t), x: r1(H.x), z: r1(H.z), hp: Math.round(H.hp), max: H.max, score: S.score, kills: S.kills, wave: S.wave, waves: S.waves, won: S.won, lost: S.lost,
      alive: S.enemies.length, foes, shots, drops: S.drops.map((p) => [r1(p.x), r1(p.z), p.kind === 'heal' ? 0 : p.kind === 'ammo' ? 1 : 2]),
      barrels: S.barrels.filter((o) => o.alive).map((o) => [r1(o.x), r1(o.z)]),
      boss: b ? { hp: Math.round(b.hp / b.max * 100) / 100, phase: b.phase, x: r1(b.x), z: r1(b.z), st: ST_CODE[b.st] || 0, n: S.bossN, of: T.bosses.length } : null,
      gun: g.gun, mag: g.mag, reserve: g.reserve, guns: guns.list.length, melee: !!T.melee, ranged: T.weapons.length > 0, dash: H.dashCd <= 0,
      phase: gs.phase || '', arena: [W, D], covers: LAY.covers.map((c) => [r1(c.x), r1(c.z), r1(c.r)]), balance: bm.state(),
      goal: { type: GOAL, x: r1(a[0]), z: r1(a[1]), ring: a[2], go: [r1(go[0]), r1(go[1])], ...gs },
      obj: O ? { x: r1(O.x), z: r1(O.z), r: O.r, hp: Math.round(O.hp), max: O.max } : null,
      blocks: walls ? LAY.blocks.filter(solid).map((k) => [r1(k.x), r1(k.z), r1(k.w), r1(k.d)]) : [], ...(city ? { city: city.snap() } : {}),
    }
  }

  // Мир по снимку прежнего хозяина (genre-topdown-net.js, unpack): d { seed, t, score, kills, wave, waves, bossN, won, lost,
  // heroes [{ id, n, x, z, hp, max, aim, down, inv, k, have, cur, mag }], enemies [{ id, kind, bi, x, z, hp, max,
  // elite, mini, idle }], drops, barrels [alive], open, key, keyAt, pull, zone, goal (save() цели) }.
  // Враги берут числа своего вида заново (поведение с начала), цель продолжает с того же места.
  function restore(d) {
    reset(d.seed || 1)
    // Что цель поставила при сбросе (гарнизон, ключник, объект), приходит из снимка.
    later = []; ev.length = 0
    S.enemies = []; S.drops = []; S.shots = []; S.boss = S.mini = S.obj = null
    const hs = (d.heroes || []).filter((h) => h && typeof h.id === 'string')
    const mine = hs.find((h) => h.id === meId)
    S.heroes = []
    for (const h of mine ? hs : [{ id: meId, n: meN }, ...hs]) {
      const o = h.id === meId ? S.hero : newHero(0, 0, h.id, h.n | 0)
      o.n = h.n | 0
      if (Number.isFinite(h.x) && Number.isFinite(h.z)) { o.x = h.x; o.z = h.z }
      for (const k of ['hp', 'max', 'aim', 'down', 'inv', 'k']) if (Number.isFinite(h[k])) o[k] = h[k]
      o.guns = o === S.hero && !h.have ? guns : makeGuns(o, { have: h.have || [], cur: h.cur, mag: Number.isFinite(h.mag) ? h.mag : -1 })
      if (o === S.hero) { guns = o.guns; S.heroes.unshift(o) } else S.heroes.push(o)
    }
    for (const k of ['t', 'score', 'kills', 'wave', 'waves', 'bossN', 'zone', 'clock', 'pull']) if (Number.isFinite(d[k])) S[k] = d[k]
    S.key = !!d.key; S.won = !!d.won; S.lost = !d.won && !!d.lost; if (S.lost) S.why = 'hero'
    if (Array.isArray(d.keyAt)) S.keyAt = d.keyAt.slice(0, 2)
    if (d.open && LAY.door) { S.open = true; nav.build(true); fields.clear() }
    let top = 0
    for (const r of d.enemies || []) {
      const boss = r.bi >= 0 && T.bosses[r.bi], kind = boss ? 'boss' : r.kind
      if (!boss && !T.enemies[kind]) continue
      const e = enemyOf(kind, boss ? r.bi : -1, [r.x, r.z])
      if (r.elite) { e.elite = true; e.dmg *= 1.3; e.speed *= 1.12; e.r *= 1.15; e.size *= 1.15; e.score *= 3 }
      if (r.mini) { e.mini = true; e.dmg *= 1.4; e.r *= 1.45; e.size *= 1.5; e.score *= 8; S.mini = e }
      e.max = Number.isFinite(r.max) ? r.max : e.max; e.hp = Math.min(e.max, Number.isFinite(r.hp) ? r.hp : e.max)
      e.idle = !!r.idle; e.id = r.id | 0
      top = Math.max(top, e.id)
      S.enemies.push(e)
      if (boss) { S.boss = e; bm.boss(e); e.phase = e.hp / e.max > 0.66 ? 1 : e.hp / e.max > 0.33 ? 2 : 3 }
    }
    for (const p of d.drops || []) { if (p && p.kind) { S.drops.push({ ...p }); top = Math.max(top, p.id | 0) } }
    if (Array.isArray(d.barrels)) S.barrels.forEach((b, i) => { b.alive = d.barrels[i] !== false })
    uid = Math.max(uid, top + 1)
    goal = makeGoal(C, '', d.goal || {})
    return S
  }

  reset(opt.seed || 1)
  // Для своего кода (genre-topdown-extend.js): урон герою и врагу, враг, взрыв, подбор, победа и поражение.
  const ext = {
    hurt: (dmg, x, z, h) => hurt(dmg, x, z, h || S.hero),
    damage: (e, dmg, dx, dz) => damage(e, dmg, dx || 0, dz || 0, 0.5),
    spawn: (kind, at) => spawn(kind, at || null),
    explode: (x, z, r, dmg) => explode(x, z, r, dmg, 0, 'extra'),
    take: (p, h) => take(p, h || S.hero),
    drop: (p) => { const d = { id: uid++, life: 20, ...p }; S.drops.push(d); return d },
    win: () => { const was = S.won; win(false); return !was && S.won },
    lose: (why) => lose(why),
  }
  return {
    T, layout: LAY, nav, step, snapshot, reset: (seed) => reset(seed), focusNames: names, nearest, defOf, ext, city,
    focus(name) { if (!names.includes(name)) return false; reset(S ? Math.floor(S.t * 1000) + 3 : 3, name); return true },
    // Сеть: свой герой (id и место), герои комнаты, ввод остальных на следующий шаг, мир по снимку.
    seat(id, n) { meId = String(id || 'solo'); meN = n | 0; S.hero.id = meId; S.hero.n = meN },
    join, leave, restore,
    feed(map) { fed = map || null },
    heroOf: (id) => S.heroes.find((h) => h.id === id) || null,
    get S() { return S }, get guns() { return guns }, get goal() { return goal }, get meter() { return bm }, get events() { return ev },
  }
}
