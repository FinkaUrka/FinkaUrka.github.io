/*
 * genre-rpg-sim.js: бой движка genre-rpg.js без Phaser и DOM.
 *
 *   const sim = createSim(T, chapter, { seed, rules, hero })   // T: тема после normalizeTheme; hero: герой правил RPG
 *   const events = sim.step(dt, inp)                            // inp: { mx, my, attack, roll, potion }
 *
 * Мир: клетки (genre-rpg-world.js), x вправо, y вниз. Герой ходит в 8 сторон, бьёт дугой перед собой; серия из трёх
 * ударов с окном ввода: нажатие во время удара встаёт в очередь, после удара есть COMBO.window секунд на следующий,
 * третий удар шире, дальше и сильнее (приём из демо Godot finite_state_machine, weapon/sword.gd). Перекат: рывок с
 * неуязвимостью ROLL.safe секунд, им же отменяется замах. Враги по ролям, как в genre-topdown: melee (подошёл,
 * замах, удар), runner (прицел и таран по прямой, о стену оглушается), shooter (держит дистанцию и стреляет), tank
 * (медленный, бьёт по кругу); спят, пока герой далеко, просыпаются комнатой, идут по полю расстояний от героя.
 * Вожак главы в зале за воротами: приёмы темы (charge slam summon volley ring), вторая фаза с половины здоровья.
 * Добыча, опыт, уровни, сумка, зелья, этапы задания: правила genre-rpg-rules.js. События шага (swing hit kill hurt
 * drop pickup levelup gate boss...) читает вид (картинка, звук, тряска) и свой код игры. Для бота: snapshot().
 * Толпа (genre-steer.js, вторая ось y): на ходу враг обходит соседей заранее, ближний бой занимает места вокруг
 * героя и окружает, кому места не хватило, ждёт на внешнем кольце; расталкивание после шага остаётся страховкой.
 */
import { ROLE_STATS, BOSS_STATS, WEAPONS, DIFFICULTY } from './genre-rpg-theme.js'
import { makeRules, makeGoals, afterArmor, mulberry, xpNeed, POTION_MAX, LEVEL_HEAL } from './genre-rpg-rules.js'
import { makeWorld, makeField, makeSeen, solid, los, losWide, GATE } from './genre-rpg-world.js'
import { makeGuns } from './genre-rpg-guns.js'
import { makeCrowd, makeRing, ringPoint, ringRadius, waitRings, swerve, AVOID_DT } from './genre-steer.js'

export const HERO_R = 0.3
export const ROLL = { time: 0.34, speed: 9.5, safe: 0.3, cd: 0.75 }
// Серия: окно ввода после удара, множители урона, дуги и досягаемости по номеру удара.
export const COMBO = { window: 0.45, hitAt: 0.45, mult: [1, 1.1, 1.7], arc: [1, 1, 1.4], range: [1, 1, 1.2] }
export const FOCUS = ['half', 'danger', 'boss', 'chest', 'last']
// Места у героя (клетки): ближний бой ближе ENGAGE занимает одно из SEATS мест по кругу; без места ждёт на кольце WAIT.
const SEATS = 8, ENGAGE = 5, WAIT = 1.9, SEAT_ROLE = { melee: 1, runner: 1, tank: 1 }
const TAU = Math.PI * 2
export const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d }
const snap8 = (a) => Math.round(a / (Math.PI / 4)) * (Math.PI / 4)

export function createSim(T, ci = 0, opt = {}) {
  ci = Math.max(0, Math.min(T.chapters.length - 1, ci | 0))
  const C = T.chapters[ci], last = ci >= T.chapters.length - 1, seed = (opt.seed || 1) + ci * 101
  const rnd = mulberry(seed * 7 + 3)
  const R = opt.rules || makeRules({ names: T.loot, rng: mulberry(seed * 13 + 5) })
  const rpg = opt.hero || R.newHero(T.hero)
  const W = opt.world || makeWorld(T, ci, opt.seed || 1)
  const F = makeField(W), diff = DIFFICULTY[T.difficulty] || 1, weapon = WEAPONS[T.hero.weapon] || WEAPONS.sword
  // Задание не больше того, что есть в мире (редкое зерно могло не уместить все предметы или врагов).
  const have = C.quest.type === 'find' ? W.items.filter((i) => i.kind === 'quest').length : C.quest.type === 'kill' ? W.spawns.length : 0
  const goals = makeGoals(have ? { ...C.quest, count: Math.max(1, Math.min(C.quest.count, have)) } : C.quest)
  let ev = []
  const emit = (type, o) => { const e = Object.assign({ type }, o); ev.push(e); return e }
  let st = R.stats(rpg)
  const H = { x: W.start.x, y: W.start.y, r: HERO_R, hp: st.maxHp, max: st.maxHp, face: Math.PI / 2, st: 'idle', stT: 0, combo: 0, comboT: 0, queued: false, hitDone: false, swing: 0.3, rollCd: 0, rx: 0, ry: 1, inv: 0, potCd: 0, kx: 0, ky: 0, moving: false }
  const S = {
    t: 0, over: false, won: false, why: '', endT: -1, hero: H, rpg, foes: [], shots: [], drops: [], zones: [], boss: null,
    crates: W.crates.map((c, i) => ({ id: i, x: c.x, y: c.y, alive: true })), gateOpen: goals.stage !== 'quest',
    chest: { x: W.chest.x, y: W.chest.y, shown: false, open: false }, goals, kills: 0, score: 0, sinceItem: 0, lockT: 0, nextId: 1, taken: 0,
  }
  // Без уровней и добычи (простой шутер) герой не растёт: враги следующих глав крепнут слабее.
  const grows = (!T.rpg || T.rpg.levels !== false) || (!T.rpg || T.rpg.loot !== false)
  const hpK = (1 + (grows ? 0.7 : 0.3) * ci) * diff, dmgK = (1 + (grows ? 0.35 : 0.2) * ci) * diff, xpK = 1 + 0.5 * ci, itemLvl = 1 + ci * 2
  // Бой темы: ближний, стрельба или оба; добыча (вещи) и уровни героя включаются темой.
  const melee = T.combat !== 'shoot', lootOn = !T.rpg || T.rpg.loot !== false, levelsOn = !T.rpg || T.rpg.levels !== false
  const fog = makeSeen(W)
  S.seen = fog.seen; S.seenRev = 1
  fog.look(H.x, H.y, S.gateOpen)
  let fogT = 0.15
  const crowd = makeCrowd({ cell: 1.5 }), ring = makeRing(SEATS), seatOpen = new Uint8Array(SEATS), seated = [], SP = [0, 0], AV = [0, 0, 0, 1]
  let seatT = 0, seatN = 0

  // ---------- мир ----------
  function blocked(x, y, r, open) {
    const a = Math.floor(x - r), b = Math.floor(x + r), c = Math.floor(y - r), d = Math.floor(y + r)
    if (solid(W, a, c, open) || solid(W, b, c, open) || solid(W, a, d, open) || solid(W, b, d, open)) return true
    if (r <= 0.5) return false
    const mx = Math.floor(x), my = Math.floor(y)
    return solid(W, mx, c, open) || solid(W, mx, d, open) || solid(W, a, my, open) || solid(W, b, my, open) || solid(W, mx, my, open)
  }
  // Шаг по осям со скольжением вдоль стены; true: упёрся. Зацепился углом на прямом ходу: если проход рядом
  // (до трети клетки поперёк), сдвигает к нему, как в старых приключениях с видом сверху.
  function move(e, dx, dy, open) {
    let hit = false
    if (Math.abs(dx) < 1e-7) dx = 0
    if (Math.abs(dy) < 1e-7) dy = 0
    if (dx) { if (!blocked(e.x + dx, e.y, e.r, open)) e.x += dx; else { hit = true; if (!dy) nudge(e, dx, 0, open) } }
    if (dy) { if (!blocked(e.x, e.y + dy, e.r, open)) e.y += dy; else { hit = true; if (!dx) nudge(e, 0, dy, open) } }
    return hit
  }
  function nudge(e, dx, dy, open) {
    const s = Math.abs(dx || dy)
    for (const off of [0.12, 0.24, 0.36, 0.5]) for (const k of [1, -1]) {
      const ox = dy ? k * off : 0, oy = dx ? k * off : 0
      if (blocked(e.x + ox + dx, e.y + oy + dy, e.r, open)) continue
      const px = dy ? k * s : 0, py = dx ? k * s : 0
      if (!blocked(e.x + px, e.y + py, e.r, open)) { e.x += px; e.y += py }
      return
    }
  }
  const sees = (f) => los(W, f.x, f.y, H.x, H.y, S.gateOpen)
  const hfBuf = new Int16Array(W.w * W.h), gfBuf = new Int16Array(W.w * W.h)
  let hf = null, hfCell = -1, hfOpen = null
  function heroField() {
    const c = Math.floor(H.y) * W.w + Math.floor(H.x)
    if (c !== hfCell || hfOpen !== S.gateOpen || !hf) { hfCell = c; hfOpen = S.gateOpen; hf = F.from(H.x, H.y, S.gateOpen, hfBuf) }
    return hf
  }

  // ---------- враги ----------
  function addFoe(k, x, y, o = {}) {
    const d = T.enemies[Math.max(0, Math.min(T.enemies.length - 1, k | 0))], rs = ROLE_STATS[d.role]
    const f = {
      id: S.nextId++, k, role: d.role, name: d.name, x, y, r: rs.r, size: rs.size || 1, hp: Math.max(1, Math.round(d.hp * hpK)), max: 0, speed: d.speed, dmg: Math.max(1, Math.round(d.damage * dmgK)),
      xp: Math.round(rs.xp * xpK), st: 'chase', stT: 0, cd: 0.3 + rnd() * 0.8, face: Math.PI / 2, awake: !!o.awake, room: o.room == null ? -1 : o.room, kx: 0, ky: 0, alive: true, summoned: !!o.summoned, left: 0, struck: false, moving: false,
      ci: -1, av: 0, as: 1, avT: (S.nextId % 3) / 60, vx: 0, vy: 0, px: x, py: y, slot: -1, seat: 0, sa: 0, sd: 0, sw: 0, rho: 0, wr: 0,
    }
    f.max = f.hp
    S.foes.push(f)
    return f
  }
  for (const s of W.spawns) addFoe(s.k, s.x, s.y, { room: s.room })
  const B0 = C.boss
  const boss = {
    id: S.nextId++, k: -1, boss: true, role: 'boss', name: B0.name, x: W.boss.x, y: W.boss.y, r: Math.min(0.95, BOSS_STATS.r * (B0.size / BOSS_STATS.size)), size: B0.size, hp: Math.round(B0.hp * (1 + (grows ? 0.7 : 0.3) * ci) * diff), max: 0,
    speed: BOSS_STATS.speed, dmg: Math.max(1, Math.round(B0.damage * dmgK)), xp: Math.round(BOSS_STATS.xp * xpK), st: 'chase', stT: 0, cd: 2.2, swingCd: 0, face: Math.PI / 2, awake: false, room: -2, kx: 0, ky: 0, alive: true, moves: B0.moves, mi: 0, phase: 1, left: 0, struck: false, moving: false,
  }
  boss.max = boss.hp
  S.foes.push(boss)
  S.boss = boss
  for (const it of W.items) S.drops.push({ id: S.nextId++, x: it.x, y: it.y, kind: it.kind, t: 9, vx: 0, vy: 0, fixed: true })

  function wake(f) {
    if (f.awake) return
    f.awake = true
    if (f.boss) { emit('bossStart', { name: f.name, hp: f.hp, max: f.max, x: f.x, y: f.y }); return }
    emit('wake', { id: f.id, x: f.x, y: f.y })
    if (f.room >= 0) for (const g of S.foes) if (!g.awake && g.alive && g.room === f.room) { g.awake = true; g.cd += 0.2 + rnd() * 0.5 }
  }
  function drop(kind, x, y, extra) {
    const a = rnd() * TAU, sp = 1.5 + rnd() * 1.5
    const d = Object.assign({ id: S.nextId++, x, y, kind, t: 0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp }, extra)
    S.drops.push(d)
    emit('drop', { id: d.id, kind, x, y, rarity: d.item ? d.item.rarity : 0 })
    return d
  }
  function gainXp(n) {
    if (!levelsOn) return
    const ups = R.gainXp(rpg, n)
    if (ups) { st = R.stats(rpg); H.max = st.maxHp; if (H.hp > 0) H.hp = Math.min(H.max, H.hp + Math.ceil(H.max * LEVEL_HEAL)); emit('levelup', { level: rpg.level, x: H.x, y: H.y }) }
  }
  function openGate() {
    if (S.gateOpen) return
    S.gateOpen = true
    emit('gate', { cells: W.gate, x: W.gate[0].x + 0.5, y: W.gate[0].y + 0.5 })
  }
  function kill(f, o = {}) {
    f.alive = false
    S.zones = S.zones.filter((z) => z.id !== f.id)
    if (o.quiet) { emit('kill', { id: f.id, k: f.k, name: f.name, role: f.role, x: f.x, y: f.y, quiet: true }); return }
    S.kills++
    S.score += f.xp
    emit('kill', { id: f.id, k: f.k, name: f.name, role: f.role, x: f.x, y: f.y, xp: f.xp, boss: !!f.boss, ang: o.ang || 0 })
    gainXp(f.xp)
    if (f.boss) {
      emit('bossDown', { name: f.name, x: f.x, y: f.y })
      for (const g of S.foes) if (g.alive && g.summoned) kill(g, { quiet: true })
      S.shots.length = 0
      if (goals.on('boss') === 'chest') { S.chest.shown = true; emit('chestShow', { x: S.chest.x, y: S.chest.y }) }
      return
    }
    if (f.summoned) return
    // Добыча: золото часто, зелье редко, вещь по роли; чем дольше без вещи, тем выше шанс.
    const heavy = f.role === 'tank'
    if (rnd() < (heavy ? 1 : 0.6)) drop('gold', f.x, f.y, { n: Math.round((3 + rnd() * 5) * (1 + ci) * (heavy ? 2.5 : 1)) })
    if (rnd() < (heavy ? 0.18 : 0.08)) drop('potion', f.x, f.y)
    if (lootOn && rnd() < (heavy ? 0.5 : 0.13) + S.sinceItem * 0.07) { S.sinceItem = 0; drop('item', f.x, f.y, { item: R.rollItem(itemLvl, { luck: heavy ? 0.6 : 0 }) }) } else S.sinceItem++
    if (guns.on && guns.needAmmo() && rnd() < (heavy ? 0.7 : 0.3)) drop('ammo', f.x, f.y)
    const was = goals.stage
    const now = goals.on('kill')
    if (was === 'quest') emit('quest', { have: goals.have, need: goals.need, done: now === 'boss' })
    if (now === 'boss') openGate()
  }
  function damageFoe(f, dmg, o = {}) {
    if (!f.alive) return
    f.hp -= dmg
    wake(f)
    if (o.knock && !f.boss) { const m = f.role === 'tank' ? 0.35 : 1; f.kx += Math.cos(o.ang || 0) * o.knock * 4.2 * m; f.ky += Math.sin(o.ang || 0) * o.knock * 4.2 * m }
    // Третий удар серии и крит сбивают замах лёгкого врага (громилу и вожака не сбить).
    if ((o.stagger || o.crit) && !f.boss && f.role !== 'tank' && (f.st === 'wind' || f.st === 'aim')) { f.st = 'rest'; f.stT = ROLE_STATS[f.role].rest ? ROLE_STATS[f.role].rest - 0.35 : 0; S.zones = S.zones.filter((z) => z.id !== f.id) }
    emit(f.boss ? 'bossHit' : 'hit', { id: f.id, x: f.x, y: f.y, dmg, crit: !!o.crit, hp: Math.max(0, f.hp), max: f.max, ang: o.ang || 0 })
    if (f.boss && f.phase === 1 && f.hp > 0 && f.hp <= f.max * 0.5) { f.phase = 2; f.speed *= 1.2; emit('bossPhase', { name: f.name, x: f.x, y: f.y }) }
    if (f.hp <= 0) kill(f, o)
  }
  // force: урон своим кодом игры (game.act.damage): мимо переката, неуязвимости и брони.
  function hurtHero(raw, fx, fy, why, force) {
    if (H.st === 'dead' || S.endT >= 0) return false
    if (!force && H.st === 'roll' && H.stT < ROLL.safe) { emit('dodge', { x: H.x, y: H.y }); return false }
    if (!force && H.inv > 0) return false
    const dmg = force ? Math.max(1, Math.round(raw)) : afterArmor(raw, st.armor)
    H.hp -= dmg
    H.inv = 0.55
    const a = Math.atan2(H.y - fy, H.x - fx)
    H.kx = Math.cos(a) * 5; H.ky = Math.sin(a) * 5
    if (H.st === 'attack') { H.st = 'idle'; H.combo = 0; H.comboT = 0 }
    emit('hurt', { dmg, hp: Math.max(0, H.hp), max: H.max, why: why || '', x: H.x, y: H.y })
    if (H.hp <= 0) { H.hp = 0; H.st = 'dead'; H.stT = 0; S.endT = 1.1; S.why = why || 'hp'; emit('dead', { x: H.x, y: H.y, why: S.why }) }
    return true
  }
  function shoot(f, a, speed, dmg) {
    S.shots.push({ id: S.nextId++, x: f.x + Math.cos(a) * (f.r + 0.2), y: f.y + Math.sin(a) * (f.r + 0.2), vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, dmg, life: 2.6, r: 0.16, boss: !!f.boss })
  }
  // Места вокруг героя (раз в 0,25 с): ближний бой, что видит героя рядом. Место в стене закрыто.
  function seats(dt) {
    if ((seatT -= dt) > 0) return
    seatT = 0.25; seatN++
    seated.length = 0
    if (H.st === 'dead') return
    for (const f of S.foes) {
      if (!f.alive || !f.awake || f.boss || !SEAT_ROLE[f.role] || f.st === 'aim' || f.st === 'charge' || f.st === 'stun') { f.slot = -1; continue }
      const dx = f.x - H.x, dy = f.y - H.y, d = Math.hypot(dx, dy)
      if (d > ENGAGE || !losWide(W, f.x, f.y, H.x, H.y, S.gateOpen, f.r * 0.9)) { f.slot = -1; continue }
      const q = ringRadius(f.r, HERO_R, ROLE_STATS[f.role].reach, SEATS)
      f.sa = Math.atan2(dy, dx); f.sd = d; f.sw = q.hw; f.rho = q.rho; f.seat = seatN
      seated.push(f)
    }
    if (!seated.length) return
    for (let k = 0; k < SEATS; k++) { const a = ring.angle(k); seatOpen[k] = blocked(H.x + Math.cos(a) * 0.95, H.y + Math.sin(a) * 0.95, 0.28, S.gateOpen) ? 0 : 1 }
    ring.assign(seated, seatOpen, 2.4)
    waitRings(seated, WAIT)
  }
  // Шаг к герою: по прямой, если видит (к своему месту у героя или по кольцу ожидания), иначе по полю расстояний.
  // На ходу обходит соседей заранее (вожак идёт прямо).
  function approach(f, dt, k = 1) {
    let tx = H.x, ty = H.y, sp = f.speed * k, seat = false
    if (!losWide(W, f.x, f.y, H.x, H.y, S.gateOpen, f.r * 0.9)) { const s = F.step(heroField(), f.x, f.y, S.gateOpen); if (!s) return; tx = s.x; ty = s.y }
    else if (f.seat === seatN && k === 1) {
      const hx = f.x - H.x, hy = f.y - H.y, hd = Math.hypot(hx, hy), sa = Math.atan2(hy, hx)
      if (f.slot >= 0) ringPoint(sa, hd, ring.angle(f.slot), f.rho, SP)
      else { const a = sa + (f.id & 1 ? 0.3 : -0.3), rw = f.wr || WAIT + f.r; SP[0] = Math.cos(a) * rw; SP[1] = Math.sin(a) * rw; if (hd < rw + 1.2) sp *= 0.5 }
      if (!blocked(H.x + SP[0], H.y + SP[1], f.r * 0.8, S.gateOpen)) { tx = H.x + SP[0]; ty = H.y + SP[1]; seat = true }
      // Ждать на кольце негде (стена): стоит лицом к герою.
      else if (f.slot < 0) { f.face = Math.atan2(-hy, -hx); return }
    }
    const dx = tx - f.x, dy = ty - f.y, d = Math.hypot(dx, dy)
    if (d < (seat ? 0.08 : 0.03)) { if (seat) f.face = Math.atan2(H.y - f.y, H.x - f.x); return }
    if (seat && f.slot >= 0) sp *= Math.min(1, 0.35 + d / 0.6)
    f.face = seat ? Math.atan2(H.y - f.y, H.x - f.x) : Math.atan2(dy, dx); f.moving = true
    let wx = (dx / d) * sp, wy = (dy / d) * sp
    if (!f.boss) {
      if ((f.avT = (f.avT || 0) - dt) <= 0) { f.avT = AVOID_DT; crowd.avoid(f.ci, wx, wy, AV, f.av); f.av = AV[2]; f.as = AV[3] } else swerve(wx, wy, f.av, f.as, AV)
      wx = AV[0]; wy = AV[1]
    }
    move(f, wx * dt, wy * dt, S.gateOpen)
  }
  // Удар ближнего: по дуге перед собой, у громилы и вожака по кругу (cone = 0).
  function strike(f, reach, cone, mult = 1) {
    const dx = H.x - f.x, dy = H.y - f.y, d = Math.hypot(dx, dy)
    emit('strike', { id: f.id, x: f.x, y: f.y, ang: f.face, reach, round: !cone, boss: !!f.boss })
    if (d <= reach + HERO_R + 0.1 && (!cone || d < 0.5 || Math.abs(angDiff(Math.atan2(dy, dx), f.face)) < cone)) hurtHero(f.dmg * mult, f.x, f.y, f.name)
  }
  function foeStep(f, dt) {
    const rs = ROLE_STATS[f.role]
    if (f.kx || f.ky) { move(f, f.kx * dt, f.ky * dt, S.gateOpen); const k = Math.pow(0.0015, dt); f.kx *= k; f.ky *= k; if (Math.abs(f.kx) + Math.abs(f.ky) < 0.08) f.kx = f.ky = 0 }
    const dx = H.x - f.x, dy = H.y - f.y, d = Math.hypot(dx, dy) || 0.001, alive = H.st !== 'dead'
    f.moving = false
    if (!f.awake) { if (alive && (d < 2.6 || (d < 6.5 && sees(f)))) wake(f); return }
    f.stT += dt; f.cd -= dt
    if (!alive) return
    const aim = Math.atan2(dy, dx)
    switch (f.st) {
      case 'chase': {
        if (f.role === 'shooter') {
          const see = d < rs.keep + 3 && sees(f)
          if (see && f.cd <= 0) { f.st = 'wind'; f.stT = 0; f.face = aim; emit('wind', { id: f.id, kind: 'shot', t: rs.windup, x: f.x, y: f.y }) }
          else if (!see || d > rs.keep + 0.8) approach(f, dt)
          else if (d < rs.keep - 1.4) { f.face = aim; f.moving = true; move(f, (-dx / d) * f.speed * 0.85 * dt, (-dy / d) * f.speed * 0.85 * dt, S.gateOpen) }
          else f.face = aim
          break
        }
        if (f.role === 'runner' && f.cd <= 0 && d < rs.chargeDist && d > 1.7 && sees(f)) { f.st = 'aim'; f.stT = 0; f.face = aim; emit('wind', { id: f.id, kind: 'charge', t: rs.windup, x: f.x, y: f.y }); break }
        if (d <= rs.reach + HERO_R && f.cd <= 0) {
          f.st = 'wind'; f.stT = 0; f.face = aim
          emit('wind', { id: f.id, kind: 'melee', t: rs.windup, x: f.x, y: f.y })
          if (f.role === 'tank') S.zones.push({ id: f.id, x: f.x, y: f.y, r: rs.reach + HERO_R + 0.1, t: rs.windup, max: rs.windup })
        } else if (d > rs.reach * 0.75) approach(f, dt)
        else f.face = aim
        break
      }
      case 'wind':
        if (f.role === 'shooter') { f.face = aim; if (f.stT >= rs.windup) { shoot(f, aim, rs.bullet, f.dmg); emit('shot', { id: f.id, x: f.x, y: f.y, ang: aim }); f.st = 'chase'; f.cd = rs.every * (0.85 + rnd() * 0.3) } break }
        if (f.stT >= rs.windup) { strike(f, rs.reach, f.role === 'tank' ? 0 : 1.05); f.st = 'rest'; f.stT = 0 }
        break
      case 'aim':
        if (f.stT < rs.windup * 0.75) f.face = aim
        if (f.stT >= rs.windup) { f.st = 'charge'; f.stT = 0; f.left = rs.chargeDist + 1.5; f.struck = false; emit('charge', { id: f.id, x: f.x, y: f.y, ang: f.face }) }
        break
      case 'charge': {
        const sp = rs.charge * dt, wall = move(f, Math.cos(f.face) * sp, Math.sin(f.face) * sp, S.gateOpen)
        f.left -= sp; f.moving = true
        if (!f.struck && d < f.r + HERO_R + 0.15) f.struck = hurtHero(f.dmg * 1.25, f.x, f.y, f.name) || f.struck
        if (wall) { f.st = 'stun'; f.stT = 0; emit('stun', { id: f.id, x: f.x, y: f.y }) } else if (f.left <= 0) { f.st = 'rest'; f.stT = 0 }
        break
      }
      case 'stun': if (f.stT >= 0.9) { f.st = 'chase'; f.cd = 1.2 } break
      case 'rest': if (f.stT >= (rs.rest || 0.6)) { f.st = 'chase'; f.cd = f.role === 'runner' ? 1.5 : 0.1 } break
    }
  }
  const NEAR_BOSS = (x, y) => { const b = W.bossRoom; return x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.h }
  function bossStep(f, dt) {
    const p2 = f.phase === 2, dx = H.x - f.x, dy = H.y - f.y, d = Math.hypot(dx, dy) || 0.001, aim = Math.atan2(dy, dx), reach = BOSS_STATS.reach * (f.size / BOSS_STATS.size)
    f.moving = false
    if (!f.awake) { if (H.st !== 'dead' && NEAR_BOSS(H.x, H.y)) wake(f); return }
    f.stT += dt; f.cd -= dt; f.swingCd -= dt
    if (H.st === 'dead') return
    const zone = (r, t) => S.zones.push({ id: f.id, x: f.x, y: f.y, r, t, max: t })
    switch (f.st) {
      case 'chase': {
        if (f.cd <= 0 && f.moves.length) {
          const m = f.moves[f.mi++ % f.moves.length]
          f.stT = 0; f.face = aim; f.st = m === 'charge' ? 'aim' : m
          f.left = m === 'slam' ? (p2 ? 0.75 : 0.95) : m === 'summon' ? 0.7 : m === 'volley' ? 0.55 : m === 'ring' ? 0.8 : 0.7
          f.cd = (p2 ? 1.9 : 2.8) * (0.85 + rnd() * 0.3) + f.left
          if (m === 'slam') zone(reach + 1.1, f.left)
          emit('bossMove', { kind: m, t: f.left, x: f.x, y: f.y, ang: aim })
          break
        }
        if (d <= reach + HERO_R && f.swingCd <= 0) { f.st = 'wind'; f.stT = 0; f.face = aim; f.left = p2 ? 0.6 : BOSS_STATS.windup; zone(reach + HERO_R + 0.1, f.left); emit('wind', { id: f.id, kind: 'melee', t: f.left, x: f.x, y: f.y, boss: true }) }
        else if (d > reach * 0.7) approach(f, dt)
        else f.face = aim
        break
      }
      case 'wind': if (f.stT >= f.left) { strike(f, reach, 0); f.st = 'rest'; f.stT = 0; f.left = 0.7; f.swingCd = 0.4 } break
      case 'aim':
        if (f.stT < f.left * 0.75) f.face = aim
        if (f.stT >= f.left) { f.st = 'charge'; f.stT = 0; f.left = 7; f.struck = false; emit('charge', { id: f.id, x: f.x, y: f.y, ang: f.face, boss: true }) }
        break
      case 'charge': {
        const sp = 9.5 * dt, wall = move(f, Math.cos(f.face) * sp, Math.sin(f.face) * sp, false)
        f.left -= sp; f.moving = true
        if (!f.struck && d < f.r + HERO_R + 0.2) f.struck = hurtHero(f.dmg * 1.3, f.x, f.y, f.name) || f.struck
        if (wall || f.left <= 0) { f.st = wall ? 'stun' : 'rest'; f.stT = 0; f.left = 0.5; if (wall) emit('stun', { id: f.id, x: f.x, y: f.y, boss: true }) }
        break
      }
      case 'slam':
        if (f.stT >= f.left) { const r = reach + 1.1; emit('slam', { x: f.x, y: f.y, r }); if (d <= r + HERO_R * 0.5) hurtHero(f.dmg * 1.5, f.x, f.y, f.name); f.st = 'rest'; f.stT = 0; f.left = 0.8 }
        break
      case 'summon':
        if (f.stT >= f.left) {
          const pool = C.enemies.filter((k) => T.enemies[k].role !== 'tank'), ids = pool.length ? pool : C.enemies, n = Math.max(0, Math.min(p2 ? 3 : 2, 4 - S.foes.filter((g) => g.alive && g.summoned).length))
          for (let i = 0; i < n; i++) { const a = rnd() * TAU, g = addFoe(ids[Math.floor(rnd() * ids.length)], f.x, f.y, { awake: true, summoned: true }); g.hp = g.max = Math.max(1, Math.round(g.max * 0.6)); for (let k = 0; k < 8; k++) move(g, Math.cos(a) * 0.3, Math.sin(a) * 0.3, false); emit('summon', { id: g.id, k: g.k, x: g.x, y: g.y }) }
          f.st = 'rest'; f.stT = 0; f.left = 0.5
        }
        break
      case 'volley':
        f.face = aim
        if (f.stT >= f.left) { const n = p2 ? 7 : 5; for (let i = 0; i < n; i++) shoot(f, aim + (i - (n - 1) / 2) * 0.2, 6.5, Math.round(f.dmg * 0.7)); emit('shot', { id: f.id, x: f.x, y: f.y, ang: aim, boss: true, n }); f.st = 'rest'; f.stT = 0; f.left = 0.6 }
        break
      case 'ring':
        if (f.stT >= f.left) { const n = p2 ? 16 : 12, a0 = rnd() * TAU; for (let i = 0; i < n; i++) shoot(f, a0 + (i / n) * TAU, 5, Math.round(f.dmg * 0.7)); emit('shot', { id: f.id, x: f.x, y: f.y, ang: a0, boss: true, n, ring: true }); f.st = 'rest'; f.stT = 0; f.left = 0.7 }
        break
      case 'stun': if (f.stT >= 1.1) { f.st = 'chase'; f.cd = Math.max(f.cd, 0.8) } break
      case 'rest': if (f.stT >= f.left) f.st = 'chase'; break
    }
    // Вожак из зала не выходит.
    const b = W.bossRoom
    f.x = Math.max(b.x + f.r, Math.min(b.x + b.w - f.r, f.x)); f.y = Math.max(b.y + f.r, Math.min(b.y + b.h - f.r, f.y))
  }

  // ---------- герой ----------
  function startSwing(k) {
    H.st = 'attack'; H.stT = 0; H.combo = k; H.hitDone = false; H.queued = false; H.comboT = 0
    // Прицел сам: ближний враг в досягаемости с запасом; на ходу только те, что спереди.
    const reach = weapon.range * COMBO.range[k - 1] * 1.75
    let best = null, bs = 1e9
    for (const f of S.foes) {
      if (!f.alive) continue
      const d = Math.hypot(f.x - H.x, f.y - H.y) - f.r
      if (d > reach) continue
      const a = Math.atan2(f.y - H.y, f.x - H.x), off = Math.abs(angDiff(a, H.face))
      if (H.moving && off > 1.9) continue
      if (d + off * 0.4 < bs) { bs = d + off * 0.4; best = a }
    }
    if (best === null) for (const c of S.crates) { if (!c.alive) continue; const d = Math.hypot(c.x - H.x, c.y - H.y); if (d < weapon.range + 0.3 && d < bs) { bs = d; best = Math.atan2(c.y - H.y, c.x - H.x) } }
    if (best !== null && !H.aimLock) H.face = best
    H.swing = (weapon.time * (k === 3 ? 1.25 : 1)) / Math.min(1.25, st.speed)
    emit('swing', { k, x: H.x, y: H.y, ang: H.face, range: weapon.range * COMBO.range[k - 1], arc: Math.min(340, weapon.arc * COMBO.arc[k - 1]), time: H.swing })
  }
  function slash() {
    const k = H.combo, range = weapon.range * COMBO.range[k - 1], half = (Math.min(340, weapon.arc * COMBO.arc[k - 1]) * Math.PI) / 360
    let n = 0
    for (const f of S.foes.slice()) {
      if (!f.alive) continue
      const dx = f.x - H.x, dy = f.y - H.y, d = Math.hypot(dx, dy)
      if (d - f.r > range || (d > 0.55 + f.r && Math.abs(angDiff(Math.atan2(dy, dx), H.face)) > half)) continue
      const crit = rnd() * 100 < st.crit
      damageFoe(f, Math.max(1, Math.round(st.dmg * weapon.dmg * COMBO.mult[k - 1] * (crit ? 2 : 1) * (0.92 + rnd() * 0.16))), { crit, ang: H.face, knock: weapon.knock * (k === 3 ? 1.9 : 1), stagger: k === 3 })
      n++
    }
    for (const c of S.crates) {
      if (!c.alive) continue
      const dx = c.x - H.x, dy = c.y - H.y, d = Math.hypot(dx, dy)
      if (d > range + 0.2 || (d > 0.6 && Math.abs(angDiff(Math.atan2(dy, dx), H.face)) > half)) continue
      breakCrate(c)
    }
    if (n && st.leech && H.hp > 0) H.hp = Math.min(H.max, H.hp + st.leech)
    return n
  }
  function breakCrate(c) {
    c.alive = false
    emit('crate', { id: c.id, x: c.x, y: c.y })
    if (rnd() < 0.7) drop('gold', c.x, c.y, { n: Math.round((2 + rnd() * 4) * (1 + ci)) })
    if (rnd() < 0.16) drop('potion', c.x, c.y)
    if (guns.on && guns.needAmmo() && rnd() < 0.4) drop('ammo', c.x, c.y)
  }
  // Стрельба (genre-rpg-guns.js): оружие героя живёт в его записи правил, пули в S.bullets.
  const guns = makeGuns(T, { S, H, W, rpg, rnd, emit, damageFoe, stats: () => st, crate: breakCrate })
  // Оружие темы, которого у героя ещё нет, лежит в комнатах по пути: чем дальше оружие в списке, тем глубже.
  { const rooms = (W.rooms || []).filter((r) => r.kind === 'room'), miss = guns.on ? guns.missing() : []; miss.forEach((k, i) => { const r = rooms[Math.min(rooms.length - 1, Math.floor(((i + 1) * rooms.length) / (miss.length + 1)))]; if (r && !blocked(r.cx + 1, r.cy, 0.3, true)) S.drops.push({ id: S.nextId++, x: r.cx + 1, y: r.cy, kind: 'gun', gun: k, t: 9, vx: 0, vy: 0, fixed: true }) }) }
  function heroStep(dt, inp) {
    st = R.stats(rpg)
    H.max = st.maxHp
    if (H.hp > H.max) H.hp = H.max
    H.stT += dt; H.rollCd -= dt; H.inv -= dt; H.potCd -= dt; S.lockT -= dt
    guns.tick(dt)
    H.firing = false
    // Прицел из ввода (мышь, касание, правый стик): удар и выстрел идут в его сторону.
    const aimed = Math.hypot(+inp.aimX || 0, +inp.aimY || 0) > 0.3
    H.aimLock = aimed
    if (H.comboT > 0 && (H.comboT -= dt) <= 0) H.combo = 0
    if (H.kx || H.ky) { move(H, H.kx * dt, H.ky * dt, S.gateOpen); const k = Math.pow(0.0008, dt); H.kx *= k; H.ky *= k; if (Math.abs(H.kx) + Math.abs(H.ky) < 0.1) H.kx = H.ky = 0 }
    if (H.st === 'dead') return
    let mx = +inp.mx || 0, my = +inp.my || 0
    const ml = Math.hypot(mx, my)
    H.moving = ml > 0.25
    if (H.moving) { const a = snap8(Math.atan2(my, mx)); mx = Math.cos(a); my = Math.sin(a) } else mx = my = 0
    if (inp.potion && H.potCd <= 0) {
      const hp = R.drink(rpg, H.hp, H.max)
      if (hp > H.hp) { emit('potion', { heal: hp - H.hp, left: rpg.potions, x: H.x, y: H.y }); H.hp = hp; H.potCd = 0.8 } else if (rpg.potions <= 0) { emit('noPotion', {}); H.potCd = 0.5 }
    }
    const roll = () => {
      H.st = 'roll'; H.stT = 0; H.rollCd = ROLL.cd; H.combo = 0; H.comboT = 0; H.queued = false
      if (H.moving) { H.rx = mx; H.ry = my; H.face = Math.atan2(my, mx) } else { H.rx = Math.cos(H.face); H.ry = Math.sin(H.face) }
      emit('roll', { x: H.x, y: H.y, ang: Math.atan2(H.ry, H.rx) })
    }
    if (H.st === 'roll') {
      const hit = move(H, H.rx * ROLL.speed * dt, H.ry * ROLL.speed * dt, S.gateOpen)
      if (hit) bump()
      if (H.stT >= ROLL.time) { H.st = 'idle'; H.stT = 0 }
      return
    }
    if (H.st === 'attack') {
      if (inp.roll && H.rollCd <= 0) { roll(); return }
      if (inp.attack && melee) H.queued = true
      if (H.stT < H.swing * 0.4) move(H, Math.cos(H.face) * 1.6 * dt, Math.sin(H.face) * 1.6 * dt, S.gateOpen)
      if (!H.hitDone && H.stT >= H.swing * COMBO.hitAt) { H.hitDone = true; const n = slash(); emit('slash', { k: H.combo, n, x: H.x, y: H.y, ang: H.face }) }
      if (H.stT >= H.swing) {
        if (H.combo >= 3) { H.st = 'idle'; H.stT = 0; H.combo = 0; H.comboT = 0 }
        else if (H.queued) { if (H.moving) H.face = Math.atan2(my, mx); startSwing(H.combo + 1) }
        else { H.st = 'idle'; H.stT = 0; H.comboT = COMBO.window }
      }
      return
    }
    if (inp.roll && H.rollCd <= 0) { roll(); return }
    if (H.moving) H.face = Math.atan2(my, mx)
    if (inp.attack && melee) { if (aimed) H.face = Math.atan2(inp.aimY, inp.aimX); startSwing(H.comboT > 0 && H.combo < 3 ? H.combo + 1 : 1); return }
    // Стрельба: герой смотрит в сторону прицела и идёт чуть медленнее.
    H.firing = guns.fire(inp)
    if (H.moving) { const sp = T.hero.speed * st.speed * (H.firing ? 0.85 : 1) * dt; if (move(H, mx * sp, my * sp, S.gateOpen)) bump() }
    H.st = H.moving ? 'walk' : 'idle'
  }
  // Упёрся в закрытые ворота: подсказка «сначала задание».
  function bump() {
    if (S.gateOpen || S.lockT > 0) return
    for (const g of W.gate) if (Math.abs(g.x + 0.5 - H.x) < 1.2 && Math.abs(g.y + 0.5 - H.y) < 1.2) { S.lockT = 2.5; emit('locked', { x: g.x + 0.5, y: g.y + 0.5 }); return }
  }
  function pickups(dt) {
    for (let i = S.drops.length - 1; i >= 0; i--) {
      const d = S.drops[i]
      d.t += dt
      if (d.vx || d.vy) { const e = { x: d.x, y: d.y, r: 0.15 }; move(e, d.vx * dt, d.vy * dt, S.gateOpen); d.x = e.x; d.y = e.y; const k = Math.pow(0.004, dt); d.vx *= k; d.vy *= k; if (Math.abs(d.vx) + Math.abs(d.vy) < 0.1) d.vx = d.vy = 0 }
      if (d.t < 0.35 || H.st === 'dead') continue
      const dx = H.x - d.x, dy = H.y - d.y, dist = Math.hypot(dx, dy)
      if (d.kind === 'potion' && rpg.potions >= POTION_MAX) continue
      if (d.kind === 'ammo' && !guns.needAmmo()) continue
      if (d.kind === 'gold' && dist < 1.9 && dist > 0.05) { d.x += (dx / dist) * 7 * dt; d.y += (dy / dist) * 7 * dt }
      if (dist > 0.62) continue
      S.drops.splice(i, 1)
      if (d.kind === 'gold') { rpg.gold += d.n || 1; S.score += d.n || 1; emit('pickup', { what: 'gold', n: d.n || 1, gold: rpg.gold, x: d.x, y: d.y }) }
      else if (d.kind === 'potion') { R.addPotion(rpg, 1); emit('pickup', { what: 'potion', n: rpg.potions, x: d.x, y: d.y }) }
      else if (d.kind === 'quest') { const now = goals.on('find'); emit('pickup', { what: 'quest', n: goals.have, need: goals.need, x: d.x, y: d.y }); emit('quest', { have: goals.have, need: goals.need, done: now === 'boss' }); if (now === 'boss') openGate() }
      else if (d.kind === 'ammo') { const n = guns.addAmmo(); emit('pickup', { what: 'ammo', n, x: d.x, y: d.y }) }
      else if (d.kind === 'gun') { const r = guns.give(d.gun); if (r) emit('pickup', { what: 'gun', name: r.name, gun: r.gun, got: r.got, x: d.x, y: d.y }) }
      else if (d.kind === 'item') { const r = R.take(rpg, d.item); S.taken++; emit('pickup', { what: 'item', item: r.item, equipped: r.equipped, sold: r.sold || null, better: R.isBetter(rpg, r.item) && !r.equipped, x: d.x, y: d.y }) }
    }
  }
  function openChest() {
    S.chest.open = true
    const items = []
    if (lootOn) for (let i = 0; i < 2; i++) { const r = R.take(rpg, R.rollItem(itemLvl + 1, { min: i === 0 && last ? 2 : 1 })); S.taken++; items.push({ item: r.item, equipped: r.equipped, sold: r.sold || null }) }
    if (guns.on) guns.addAmmo()
    const gold = 30 * (ci + 1)
    rpg.gold += gold; S.score += gold + 100
    R.addPotion(rpg, 1)
    emit('chest', { x: S.chest.x, y: S.chest.y, items, gold })
    if (goals.on('chest') === 'done') S.endT = 1.6
  }

  // ---------- шаг ----------
  function step(dt, inp = {}) {
    // События действий своего кода между шагами (ev) уходят вместе с событиями шага.
    const out = ev
    if (S.over) { ev = []; return out }
    S.t += dt
    if (S.endT >= 0) { S.endT -= dt; if (S.endT <= 0) finish(H.st !== 'dead' && goals.stage === 'done', S.why) }
    heroStep(dt, inp)
    // Толпа: проснувшиеся в сетку соседей (скорость по ходу прошлого шага), места у героя.
    crowd.begin()
    for (const f of S.foes) { if (f.alive && f.awake) { f.ci = crowd.add(f.x, f.y, f.vx, f.vy, f.r, f.boss || f.role === 'tank' ? 1.6 : 1); f.px = f.x; f.py = f.y } else f.ci = -1 }
    seats(dt)
    for (const f of S.foes) { if (!f.alive) continue; if (f.boss) bossStep(f, dt); else foeStep(f, dt) }
    // Тела не лезут друг в друга (страховка, только пары рядом): враги расходятся, герой не проходит сквозь врага.
    const live = S.foes.filter((f) => f.alive && f.awake)
    crowd.begin()
    for (const f of live) { crowd.add(f.x, f.y, 0, 0, f.r); if (dt > 0 && f.ci >= 0) { f.vx = (f.x - f.px) / dt; f.vy = (f.y - f.py) / dt } }
    crowd.pairs((i, j) => {
      const a = live[i], b = live[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, o = a.r + b.r - d
      if (o <= 0) return
      const ka = a.boss ? 0 : b.boss ? 1 : 0.5, nx = dx / d, ny = dy / d
      if (ka) move(a, -nx * o * ka, -ny * o * ka, S.gateOpen)
      if (1 - ka) move(b, nx * o * (1 - ka), ny * o * (1 - ka), S.gateOpen)
    }, 1)
    for (let i = 0; i < live.length; i++) {
      const a = live[i]
      if (H.st === 'dead' || H.st === 'roll' || a.st === 'charge') continue
      const dx = H.x - a.x, dy = H.y - a.y, d = Math.hypot(dx, dy) || 0.01, o = a.r * 0.85 + H.r - d
      if (o > 0) { if (a.boss || a.role === 'tank') move(H, (dx / d) * o, (dy / d) * o, S.gateOpen); else move(a, (-dx / d) * o, (-dy / d) * o, S.gateOpen) }
    }
    for (let i = S.shots.length - 1; i >= 0; i--) {
      const s = S.shots[i]
      s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt
      if (s.life <= 0 || solid(W, Math.floor(s.x), Math.floor(s.y), S.gateOpen)) { S.shots.splice(i, 1); emit('impact', { x: s.x, y: s.y }); continue }
      if (H.st !== 'dead' && Math.hypot(s.x - H.x, s.y - H.y) < s.r + HERO_R && hurtHero(s.dmg, s.x - s.vx, s.y - s.vy, 'shot')) { S.shots.splice(i, 1); emit('impact', { x: s.x, y: s.y, hero: true }) }
    }
    for (let i = S.zones.length - 1; i >= 0; i--) if ((S.zones[i].t -= dt) <= 0) S.zones.splice(i, 1)
    if (guns.on) guns.fly(dt)
    if ((fogT -= dt) <= 0) { fogT = 0.15; if (fog.look(H.x, H.y, S.gateOpen)) S.seenRev++ }
    pickups(dt)
    if (S.chest.shown && !S.chest.open && H.st !== 'dead' && Math.hypot(H.x - S.chest.x, H.y - S.chest.y) < 0.95) openChest()
    ev = []
    return out
  }
  function finish(won, why) {
    if (S.over) return
    S.over = true; S.won = !!won; S.why = why || S.why
    emit(won ? 'clear' : 'lose', { chapter: ci + 1, why: S.why, kills: S.kills, score: S.score })
  }

  // ---------- цель и снимок ----------
  // Цель этапа и точка пути к ней (стрелка игроку и путь боту): поле расстояний от цели, от героя по нему вперёд,
  // пока точку видно.
  let goal = null, goalT = -1
  function goalNow() {
    if (goal && goal.stage === goals.stage && S.t - goalT < 0.2) return goal
    goalT = S.t
    const stage = goals.stage, hd = heroField(), at = (o) => hd[Math.floor(o.y) * W.w + Math.floor(o.x)]
    let tg = null, what = ''
    const nearest = (list) => { let b = null, bd = 1e9; for (const o of list) { const v = at(o), d = v < 0 ? 900 + Math.hypot(o.x - H.x, o.y - H.y) : v; if (d < bd) { bd = d; b = o } } return b }
    if (stage === 'quest' && goals.type === 'kill') { tg = nearest(S.foes.filter((f) => f.alive && !f.boss)); what = 'enemy' }
    else if (stage === 'quest') { tg = nearest(S.drops.filter((d) => d.kind === 'quest')); what = 'item' }
    else if (stage === 'boss') { tg = boss.alive ? boss : null; what = 'boss' }
    else if (stage === 'chest') { tg = S.chest; what = 'chest' }
    if (!tg) { goal = null; return null }
    let go = { x: tg.x, y: tg.y }
    if (!losWide(W, H.x, H.y, tg.x, tg.y, S.gateOpen, 0.32)) {
      const gf = F.from(tg.x, tg.y, S.gateOpen, gfBuf)
      let cur = { x: H.x, y: H.y }, seen = null
      for (let i = 0; i < 5; i++) { const s = F.step(gf, cur.x, cur.y, S.gateOpen); if (!s) break; if (i > 0 && !losWide(W, H.x, H.y, s.x, s.y, S.gateOpen, 0.32)) break; seen = s; cur = s }
      if (seen) go = { x: seen.x, y: seen.y }
    }
    goal = { what, stage, x: tg.x, y: tg.y, go, id: tg.id || 0 }
    return goal
  }
  const r2 = (v) => Math.round(v * 100) / 100
  function snapshot() {
    const g = goalNow()
    return {
      t: r2(S.t), chapter: ci + 1, chapters: T.chapters.length, stage: goals.stage, quest: goals.type, have: goals.have, need: goals.need, gateOpen: S.gateOpen,
      hero: { x: r2(H.x), y: r2(H.y), hp: Math.round(H.hp), max: H.max, st: H.st, face: r2(H.face), combo: H.combo, rollCd: r2(Math.max(0, H.rollCd)), level: rpg.level, xp: rpg.xp, xpNeed: xpNeed(rpg.level), potions: rpg.potions, gold: rpg.gold, dmg: st.dmg, armor: st.armor, power: st.power },
      foes: S.foes.filter((f) => f.alive).map((f) => ({ id: f.id, x: r2(f.x), y: r2(f.y), r: f.r, role: f.role, st: f.st, awake: f.awake, hp: f.hp, max: f.max, face: r2(f.face), wind: f.st === 'wind' || f.st === 'aim' ? r2(Math.max(0, (f.boss ? f.left : ROLE_STATS[f.role].windup) - f.stT)) : 0 })),
      shots: S.shots.map((s) => ({ x: r2(s.x), y: r2(s.y), vx: r2(s.vx), vy: r2(s.vy) })), zones: S.zones.map((z) => ({ x: r2(z.x), y: r2(z.y), r: r2(z.r), t: r2(z.t) })),
      drops: S.drops.map((d) => ({ x: r2(d.x), y: r2(d.y), kind: d.kind, can: !((d.kind === 'potion' && rpg.potions >= POTION_MAX) || (d.kind === 'ammo' && !guns.needAmmo())) })), crates: S.crates.filter((c) => c.alive).length,
      boss: boss.alive && boss.awake ? { hp: boss.hp, max: boss.max, x: r2(boss.x), y: r2(boss.y), name: boss.name, phase: boss.phase } : null,
      chest: S.chest.shown && !S.chest.open ? { x: S.chest.x, y: S.chest.y } : null, goal: g ? { what: g.what, x: r2(g.x), y: r2(g.y), go: { x: r2(g.go.x), y: r2(g.go.y) } } : null,
      combat: T.combat, gun: guns.info(), aim: guns.on ? !!guns.target((guns.info() || {}).type === 'shotgun' ? 5 : 8.5) : false, bullets: S.bullets.length,
      better: lootOn && !!R.best(rpg), bag: rpg.bag.length, kills: S.kills, score: S.score, won: S.over && S.won, lost: S.over && !S.won, over: S.over,
    }
  }

  // ---------- точки проверки и ручки своего кода ----------
  function place(name) {
    if (name === 'half' && goals.stage === 'quest') { goals.have = Math.floor(goals.need / 2); const g = goalNow(); if (g && g.what !== 'boss') { H.x = W.start.x; H.y = W.start.y } }
    if (name === 'danger') H.hp = Math.max(1, Math.round(H.max * 0.25))
    if (name === 'boss' || name === 'chest') {
      goals.stage = 'boss'; S.gateOpen = true
      const b = W.bossRoom
      H.x = b.x + 1.5; H.y = W.boss.y; if (blocked(H.x, H.y, H.r, true)) { H.x = W.boss.x - 2.5; H.y = W.boss.y }
      if (name === 'chest') { boss.alive = false; goals.stage = 'chest'; S.chest.shown = true }
    }
    hf = null; goal = null
  }
  const api = {
    S, W, T, R, rules: R, chapter: ci, step, snapshot, finish, place, goalNow, blocked,
    flush() { const out = ev; ev = []; return out },
    heal(n) { if (H.st !== 'dead') H.hp = Math.min(H.max, H.hp + Math.max(1, n | 0)) },
    hurtBy(n) { hurtHero(Math.max(1, n | 0), H.x, H.y - 1, 'act', true) },
    spawn(k, x, y) { let px = x, py = y; if (blocked(px, py, 0.4, true)) { px = H.x; py = H.y } const f = addFoe(k, px, py, { awake: true }); emit('summon', { id: f.id, k: f.k, x: f.x, y: f.y }); return f.id },
    xp(n) { gainXp(Math.max(0, n | 0)) },
    drop(kind, x, y, extra) { return drop(kind, x, y, extra).id },
    give(item) { const r = R.take(rpg, item); S.taken++; emit('pickup', { what: 'item', item: r.item, equipped: r.equipped, sold: r.sold || null, better: false, x: H.x, y: H.y }); return r },
    equip(id) { const r = R.equip(rpg, id); if (r) { st = R.stats(rpg); H.max = st.maxHp; H.hp = Math.min(H.hp, H.max); emit('equip', { item: r.item, old: r.old || null }) } return r },
    sell(id) { const r = R.sell(rpg, id); if (r) emit('sell', { item: r.item, gold: r.gold }); return r },
    buyPotion() { const ok = R.buyPotion(rpg); if (ok) emit('pickup', { what: 'potion', n: rpg.potions, x: H.x, y: H.y, bought: true }); return ok },
    openGate, damageFoe, stats: () => R.stats(rpg), guns, fog,
  }
  return api
}

export { GATE }
