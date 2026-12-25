/*
 * genre-fps-sim.js: бой движка genre-fps.js без three и DOM.
 *
 *   const sim = createSim(T, Golem.mech, { touch, seed })   // T: тема после normalizeTheme
 *   const events = sim.step(dt, inp)
 *   inp: { ax, ay (ход: ось как Golem.input.axis), dyaw, dpitch (поворот, рад), fire, aim, jump, run, crouch, reload, next, slot }
 *
 * Мир: x вправо, z назад, y вверх; yaw 0 смотрит в -z, как камера three. Уровень genre-fps-level.js, двери,
 * столкновения и лучи genre-fps-world.js, враги genre-fps-ai.js, цель genre-fps-goal.js. Оружие M.guns
 * (blocks.js), метрики баланса M.balance.meter (mech.js). Герой: бег, присед, прыжок (на ящик можно запрыгнуть),
 * броня берёт 60 % урона. Выстрел лучом из глаз с разбросом (растёт от очереди, бега и прыжка, меньше сидя),
 * дробь, пробитие, взрыв в точке, попадание в голову (множитель оружия). События кадра (shot, impact, hit, kill,
 * hurt, ...) читает отклик (genre-fps.js): картинка, звук, тряска. Состояние для бота: snapshot().
 *
 * Толпа (genre-steer.js): сетка соседей на шаг, обход заранее (в genre-fps-ai.js), места вокруг героя для
 * ближнего боя (seats, place), расталкивание после хода как страховка (только пары рядом). Шаг боя не длиннее 1/30 с:
 * длинный кадр делится на подшаги (события копятся в один список, разовые нажатия и поворот взгляда только в
 * первом), быстрое тело (таран, отдача взрыва) идёт частями не длиннее 0,3 м и не проскакивает стену.
 *
 * Взрослый бой (style: 'real' или humans: true, genre-fps-tactics.js): попадания по костям (genre-fps-zones.js,
 * голова ×2..3, руки и ноги меньше, нога — хромает, рука — мажет), враги-люди с реакцией, ошибкой прицела, слухом
 * (выстрелы дальше, шаги героя) и тактикой бойца. В мульте всё как было.
 *
 * Прицел (inp.aim, genre-fps-aim.js, во всех играх): H.ads 0..1, в прицеле разброс и отдача меньше, ход медленнее, бега нет.
 * Гранаты (inp.nade, genre-fps-nade.js): запас H.nades из T.hero.grenades, подбор kind 'nade', в снимке nades и live.
 *
 * Стороны (genre-fps-team.js): S.units — герой и союзники (S.allies, сторона 0) и враги (сторона 1). Несколько подряд и
 * серия героя во всех целях (события multi, streak; правила team-match.js). Союзники (T.allies) и командные цели
 * (tdm, domination, capture) включает только тема: без них бой прежний, шаг в шаг. Тактический режим с раундами
 * (T.tac, mode 'bomb'): вместо genre-fps-team.js стоит genre-fps-tac.js с тем же набором вызовов; inp.use: действие.
 */
import { ROLE_STATS, BOSS_STATS } from './genre-fps-theme.js'
import { makeLevel, CS, CRATE_H, WALL_H } from './genre-fps-level.js'
import { makeTacLevel } from './genre-fps-tac-map.js'
import { makeWorld } from './genre-fps-world.js'
import { think, body, eyeOf, ST, yawTo } from './genre-fps-ai.js'
import { makeGoal, focusNames } from './genre-fps-goal.js'
import { makeCrowd, makeRing, ringPoint, ringRadius, waitRings, subSteps, moveSteps } from './genre-steer.js'
import { beastHit } from './genre-bestiary.js'
import { castMode, beastFoe, beastZone } from './genre-beasts.js'
import { zoneCast, ZONE_DMG, headMul } from './genre-fps-zones.js'
import { proOf, proInit, aimErr, hearSteps } from './genre-fps-tactics.js'
import { KNIFE, tacKeys, makeStab, aimHold } from './genre-fps-tac-knife-sim.js'
import { stepAim, aimSpread, aimKick, aimSpeed } from './genre-fps-aim.js'
import { makeNades, nadeSpots, NADE } from './genre-fps-nade.js'
import { makeTeam, teamOn } from './genre-fps-team.js'
import { makeTac } from './genre-fps-tac.js'
import { makeMatch } from './team-match.js'
import { makeSnap } from './genre-fps-snap.js'

export const HERO_R = 0.32
const EYE = 1.62, EYE_LOW = 1.05, GRAV = 20, JUMP = 7.2
// По мотивам Doodle District (doodleshooter.vercel.app). coyote: прыжок ещё берётся столько секунд после схода с края;
// buffer: нажатый до посадки прыжок помнится столько секунд; runOut: огонь снимает бег сразу, первый выстрел через
// столько секунд (ствол успевает подняться из позы бега). slide: подкат — присед на бегу быстрее from·скорость героя:
// скорость до top·скорость героя, трение fric м/с², конец ниже end·скорость героя или в воздухе дольше air с.
export const HERO_FEEL = { coyote: 0.13, buffer: 0.15, runOut: 0.1, slide: { from: 1.2, top: 1.9, fric: 6.5, end: 0.55, air: 0.35 } }
// The tactical match (Dima 11.12: hard to hit): a steadier hero, the spread, its growth per shot and the view kick of the old shooters scaled down
const TAC_STEADY = { spread: 0.65, bloom: 0.2, kick: 0.6 }
const TAC_BOT_SPREAD = 1.2
const SHOT_SPEED = { bullet: 19, arrow: 16, orb: 11, spit: 12, fire: 13 }
// Луч и шар, луч и вертикальный цилиндр: ближнее t > 0 или -1.
function raySphere(o, d, cx, cy, cz, r) {
  const fx = o[0] - cx, fy = o[1] - cy, fz = o[2] - cz, b = fx * d[0] + fy * d[1] + fz * d[2], c = fx * fx + fy * fy + fz * fz - r * r
  if (c < 0) return 0
  const h = b * b - c
  if (h < 0) return -1
  const t = -b - Math.sqrt(h)
  return t >= 0 ? t : -1
}
function rayCyl(o, d, cx, cz, r, y0, y1) {
  const fx = o[0] - cx, fz = o[2] - cz, a = d[0] * d[0] + d[2] * d[2]
  if (a < 1e-9) return -1
  const b = fx * d[0] + fz * d[2], c = fx * fx + fz * fz - r * r, h = b * b - a * c
  if (h < 0) return -1
  const t = (-b - Math.sqrt(h)) / a
  if (t < 0) return -1
  const y = o[1] + d[1] * t
  return y >= y0 && y <= y1 ? t : -1
}
const gauss = (R) => (R() + R() + R() - 1.5) * 0.9
// Места у героя: кто видит его ближе ENGAGE, занимает одно из SEATS мест по кругу; без места ждёт на кольце WAIT.
// От первого лица мест шесть (игрок видит часть круга), числа подобраны по победам бота на 12 зёрнах.
const SEATS = 6, ENGAGE = 6, WAIT = 3.3, SEAT_ROLE = { melee: 1, runner: 1, tank: 1 }
// Взрослый бой: у кого руки со стволом вытянуты к герою (кости рук перед грудью), чья кость тяжелее для дробин.
const AIM_UP = { shooter: 1, tank: 1, boss: 1 }, ZONE_RANK = { '': 0, arm: 1, leg: 2, body: 3, head: 4 }

export function createSim(T, M, opt = {}) {
  const lv = T.tac ? makeTacLevel(T) : makeLevel(T, T.seed)
  // Взрослый бой (genre-fps-tactics.js): только реализм и люди кодом.
  const PRO = proOf(T), stepEar = { t: 0 }, TAC_FAST = !!T.tac
  const Wd = makeWorld(lv), B = T.balance, GOAL = T.objective.type
  const names = focusNames(T, lv)
  const ev = []
  const emit = (type, o) => { ev.push(Object.assign({ type }, o)) }
  let S = null, R = Math.random, guns = null, goal = null, bm = null, uid = 1, later = [], hearT = 0
  const crowd = makeCrowd(), ring = makeRing(SEATS), seatOpen = new Uint8Array(SEATS), seated = [], SP = [0, 0], PLACE = { x: 0, z: 0, k: 1 }
  let seatT = 0, seatN = 0
  // Настоящая геометрия уровня (genre-fps-solid.js -> setSolid): null — сетка как раньше (node, тесты, бот без three).
  let solid = opt.solid || null
  const defOf = (e) => e.def || (e.boss ? T.boss : T.enemies[e.kind])
  const gunOf = (id) => T.weapons.find((g) => g.id === id)

  // ids: какие стволы в руках (тактический режим: купленные), без него по этапам темы; cur: какой держать.
  function makeGuns(ids, cur) {
    const defs = {}
    for (const g of T.weapons) defs[g.id] = { ...g, auto: true, have: ids ? ids.includes(g.id) : g.from <= 1, max: g.reserve === Infinity ? Infinity : g.reserve * 2 + g.mag, sound: g.view === 'shotgun' ? 'shells' : g.view === 'laser' ? 'cell' : g.view === 'bow' ? 'bow' : 'mag' }
    const a = M.guns({ guns: defs, start: cur || T.weapons[0].id, swap: 0.35 })
    a.on('reload', (r) => emit('reload', { gun: r.name, time: r.time }))
    a.on('empty', () => emit('empty'))
    a.on('swap', (s) => emit('swap', { gun: s.name, auto: s.auto }))
    return a
  }
  // Оружие этапов до stage (точка проверки, припасы): сразу в руках.
  function giveGuns(stage) {
    for (const g of T.weapons) if (g.from > 1 && g.from <= stage && !guns.list.includes(g.id)) guns.give(g.id)
  }

  // Ядро для цели уровня (genre-fps-goal.js) и врагов (genre-fps-ai.js).
  const C = {
    T, lv, Wd, B, M, emit, touch: !!opt.touch, crowd, place: (e) => place(e), pro: PRO,
    get S() { return S }, R: () => R(),
    spawn: (id, at, mod) => spawn(id, at, mod), spawnBoss: (at, mod) => spawnBoss(at, mod), win: (purge) => win(purge), giveGuns: (n) => giveGuns(n),
    supply: (n, at) => supply(n, at), kill: (e, d, why) => kill(e, d, why), hurt: (dmg, x, z, e) => hurt(dmg, x, z, e), objHurt: (dmg, x, z) => objHurt(dmg, x, z),
    alert: (e, why) => alert(e, why), lose: (why) => lose(why), shoot: (e, at, look, dmg, speed, size) => enemyShot(e, at, look, dmg, speed, size), explode: (...a) => explode(...a),
    bossShot: (e) => bossShot(e), volley: (e) => volley(e), rain: (e) => rain(e), summon: (e) => summon(e),
    setObj(o) { S.obj = { ...o, max: o.hp }; return S.obj },
    placeHero(c, yaw) { const H = S.hero; H.x = Wd.wx(c[0]); H.z = Wd.wz(c[1]); H.y = 0; H.vx = H.vz = H.vy = 0; if (yaw !== undefined) H.yaw = yaw },
    quietAll: (pred) => { for (const e of S.enemies.slice()) if (pred(e)) { remove(e); S.kills++ } },
    later: (t, fn) => later.push({ t, fn }),
    visible: (x, z) => Wd.los(S.hero.x, S.hero.y + 1.5, S.hero.z, x, 1.2, z),
    // Стороны (genre-fps-team.js): боец по описанию, урон бойцу (союзнику или врагу от союзника), полный запас патронов,
    // чужие для выбора цели (null — только герой, как раньше).
    makeUnit: (def, at) => makeUnit(def, at), defOf: (e) => defOf(e), hurtUnit: (u, dmg, from) => hurtUnit(u, dmg, from),
    refill: () => { for (const g of guns.list) guns.add(g, guns.defs[g].mag * 2) },
    foesOf: (e) => (TEAM ? TEAM.foesOf(e) : null),
    // Тактический режим (genre-fps-tac.js): оружие героя заново по списку купленного, его оружие и гранаты.
    regun: (ids, cur) => { guns = makeGuns(ids, cur); emit('swap', { gun: guns.cur, auto: true }) }, get guns() { return guns }, get nades() { return NADES },
  }
  // Командный бой: только когда тема дала союзников или командную цель; раунды с зарядом ведёт genre-fps-tac.js.
  const TEAM = T.tac && T.tac.mode === 'bomb' ? makeTac(C) : teamOn(T) ? makeTeam(C) : null
  let tally = null

  function reset(seed, focus) {
    R = mulberry(seed || 1)
    uid = 1; later = []; ev.length = 0; seatT = 0
    for (const d of Wd.doors.values()) { d.open = 0; d.unlocked = false; d.quiet = 0 }
    Wd.keyHeld = false
    Wd.clearFields()
    S = {
      t: 0, won: false, lost: false, why: '', score: 0, kills: 0, heads: 0, combo: 0, lastKill: -9, fired: 0, hits: 0, taken: 0, objTaken: 0,
      hero: { x: Wd.wx(lv.start[0]), y: 0, z: Wd.wz(lv.start[1]), vx: 0, vy: 0, vz: 0, yaw: lv.yaw, pitch: 0, hp: T.hero.hp, max: T.hero.hp, armor: T.hero.armor, ground: true, crouch: false, run: false, moving: false, bloom: 0, k: 1, air: 0, inv: 0, calm: 0, coy: 0, jbuf: 0, slide: false, slideAir: 0, crWas: false, noFire: 0, ads: 0, aim: false, nades: T.hero.grenades || 0 },
      enemies: [], shots: [], drops: [], barrels: lv.barrels.map((b, i) => ({ x: b[0], z: b[1], i, alive: true })), marks: [],
      boss: null, obj: null, key: false, wave: 0, waves: 1, stage: 1, focus: focus || '', alerted: 0, target: 0,
      allies: [], units: [],
    }
    S.hero.team = 0
    for (const p of lv.pickups) S.drops.push({ id: uid++, kind: p.kind, gun: p.gun, x: Wd.wx(p.c[0]), z: Wd.wz(p.c[1]), life: Infinity, placed: true })
    if (NADES.stock) { NADES.reset(); for (const [x, z] of nadeSpots(lv, Wd)) S.drops.push({ id: uid++, kind: 'nade', x, z, life: Infinity, placed: true }) }
    guns = makeGuns()
    bm = M.balance.meter()
    // Несколько подряд и серия героя (те же правила, что у командного матча): без сторон свой счётчик.
    tally = TEAM ? null : makeMatch({ count: 0, limit: 1e9 })
    if (TEAM) TEAM.reset(focus)
    goal = TEAM && TEAM.own ? TEAM.goal() : makeGoal(C, focus)
  }

  // ---------- враги ----------
  // at: клетка [cx, cz] или точка { x, z }; mod: { alert, elite, mini, keeper, patrol, quiet }.
  // Зверь кодом (genre-beasts.js, тот же выключатель, что у вида): зона попадания — его тело, а не стоячий человек.
  const beastMode0 = castMode(T, 'fps'), zones = {}
  const zoneOf = (k) => { const b = beastMode0 && beastFoe(k); return b ? zones[b] || (zones[b] = beastZone(b, T.style)) : null }
  function enemyOf(id, at, boss, def) {
    const k = def || (boss ? T.boss : T.enemies[id]), st = boss ? BOSS_STATS : ROLE_STATS[k.role]
    const hp = Math.round(k.hp * (boss ? B.bossHp : B.enemyHp)), size = k.size
    const p = Array.isArray(at) ? [Wd.wx(at[0]), Wd.wz(at[1])] : [at.x, at.z]
    return {
      id: uid++, kind: boss ? 'boss' : id, role: boss ? 'boss' : k.role, boss: !!boss, team: 1, x: p[0], y: 0, z: p[1], vx: 0, vz: 0, kx: 0, kz: 0, yaw: R() * 6.28, face: 0,
      hp, max: hp, speed: k.speed * B.enemySpeed * (0.92 + R() * 0.16), dmg: k.damage * B.enemyDamage, size, hk: beastHit(k), bz: zoneOf(k), r: 0.36 * size, score: st.score,
      st: 'idle', t: R() * 2, cd: 1 + R() * 1.5, cdSlam: 0, cv: 3, cs: 6, cc: 5, cr: 4, phase: 1, alert: false, vis: false, lost: 0, lookT: R() * 0.15, lx: p[0], lz: p[1],
      home: p, wp: null, wpT: 0, crouch: false, cover: null, coverT: 0, side: R() < 0.5 ? -1 : 1, sideT: 1, burst: 0, hitAt: -9, shot: k.shot, moves: boss ? k.moves : null,
      ci: -1, av: 0, as: 1, avT: (uid % 3) / 60, slot: -1, seat: 0, sa: 0, sd: 0, sw: 0, rho: 0, wr: 0,
      // взрослый бой (genre-fps-tactics.js): человек, боец, навык, реакция, выдержка прицела, раны, отход, очередь
      pz: false, sol: false, sk: 0.5, rt: 0, steady: 0, limpT: 0, armT: 0, fled: false, peeks: 0, bn: 2, gap: 0.2, fire: false, last: 0,
    }
  }
  function spawn(id, at, mod = {}) {
    if (!T.enemies[id]) return null
    const e = enemyOf(id, at, false)
    e.face = e.yaw
    if (mod.elite) { e.elite = true; e.hp = e.max = Math.round(e.hp * 2); e.dmg *= 1.3; e.score *= 3 }
    if (mod.mini) { e.mini = true; e.hp = e.max = Math.max(300, Math.round(e.hp * 1.6)); e.dmg *= 1.15; e.size *= 1.15; e.r *= 1.15; e.score *= 6 }
    if (mod.keeper) e.keeper = true
    if (mod.patrol) { e.st = 'patrol'; e.t = R() * 2 }
    if (mod.alert) { e.alert = true; e.st = 'hunt'; e.lx = S.hero.x; e.lz = S.hero.z; e.yaw = yawTo(S.hero.x - e.x, S.hero.z - e.z) }
    if (PRO) proInit(e, T.enemies[id], T, C)
    S.enemies.push(e)
    emit('spawn', { e, quiet: !!mod.quiet })
    return e
  }
  // Боец стороны по описанию (союзник героя, genre-fps-team.js): числа описания без множителей баланса врагов.
  function makeUnit(def, at) {
    const e = enemyOf(def.id, at, false, def)
    e.def = def; e.face = e.yaw; e.hp = e.max = Math.round(def.hp); e.dmg = def.damage; e.score = 0
    if (PRO) proInit(e, def, T, C)
    return e
  }
  // Урон бойцу стороны: союзнику — его здоровье, врагу от союзника — как от героя, но с автором by.
  function hurtUnit(u, dmg, from) {
    if (u.ally) return TEAM ? TEAM.hurtAlly(u, dmg, from) : false
    const d = from ? [u.x - from.x, 0, u.z - from.z] : [0, 0, 0], l = Math.hypot(d[0], d[2]) || 1
    damage(u, dmg, false, [u.x, 1, u.z], [d[0] / l, 0, d[2] / l], '', 'unit', from || null)
    return true
  }
  function spawnBoss(at, mod = {}) {
    if (!T.boss) return null
    const e = enemyOf('boss', at, true)
    e.r = 0.36 * e.size
    if (mod.alert) { e.alert = true; e.st = 'hunt'; e.lx = S.hero.x; e.lz = S.hero.z }
    e.yaw = e.face = yawTo(S.hero.x - e.x, S.hero.z - e.z)
    if (PRO) proInit(e, T.boss, T, C)
    S.enemies.push(e); S.boss = e
    bm.boss(e)
    if (mod.alert) emit('boss', { e })
    return e
  }
  // Тревога: этот враг и соседи рядом (зов), босс выходит с заставкой.
  // F: откуда тревога (цель бойца или герой, как раньше). Союзник героя: только сам, без зова и надписи.
  function alert(e, why, F = e.tg || S.hero) {
    if (e.alert) return
    e.alert = true; e.st = 'hunt'; e.lx = F.x; e.lz = F.z; e.lost = 0
    if (e.ally) return
    if (e.boss) emit('boss', { e })
    if (!TEAM || !TEAM.own) emit('alert', { e, why })
    for (const o of S.enemies) if (!o.alert && o !== e && Math.hypot(o.x - e.x, o.z - e.z) < 7 && (!o.boss || why === 'hit') && Wd.los(e.x, 1.5, e.z, o.x, 1.5, o.z)) later.push({ t: 0.3 + R() * 0.4, fn: () => { if (o.hp > 0 && !o.alert) { alert(o, 'call') } } })
  }
  // Выстрел героя слышат враги рядом (через стены ближе).
  function hear() {
    const H = S.hero
    for (const e of S.enemies) if (!e.alert) {
      const d = Math.hypot(e.x - H.x, e.z - H.z)
      if (e.boss && d > 10) continue
      // взрослый бой: выстрел слышно дальше (14 м сквозь стены, 32 м на виду)
      if (d < (PRO ? 14 : 8) || (d < (PRO ? 32 : 18) && Wd.los(e.x, 1.5, e.z, H.x, H.y + 1.5, H.z))) alert(e, 'hear', H)
    }
  }
  // zone (взрослый бой): head body arm leg; нога — хромает 4 с, рука — 3 с мажет и дольше целится. src 'blast': взрыв.
  // by: кто ранил (союзник героя, genre-fps-team.js); без него герой, как раньше.
  // true while a bot's shot (not the hero's) deals the damage: the hit and kill events carry unit: true, the hero's marker stays off
  let unitKill = false
  function damage(e, dmg, head, at, dir, zone, src, by) {
    if (e.hp <= 0) return
    // a fighter back in the fight under its shield: the hit only shows on the shield
    if (TEAM && TEAM.shielded(e)) { if (at) emit('shieldHit', { e, at }); return }
    const F = by || S.hero
    e.hp -= dmg; e.last = dmg
    if (zone === 'leg') e.limpT = 4
    else if (zone === 'arm') e.armT = 3
    bm.hit(e)
    if (!e.alert) alert(e, 'hit', F)
    e.lx = F.x; e.lz = F.z; e.lost = 0
    if (TEAM) { TEAM.dmg(F, e, dmg, head); if (!F.dead) e.tg = F }
    if (!e.boss) { const k = e.role === 'tank' || e.mini ? 0.25 : 1; e.kx += dir[0] * 2.2 * k; e.kz += dir[2] * 2.2 * k }
    if (e.role === 'runner' && e.st === 'aim' && dmg >= 25) { e.st = 'rest'; e.t = 0.5 }
    emit('hit', { e, dmg, head: !!head, at, dir, zone: zone || '', ...(by ? { by } : {}), ...(src === 'unit' ? { unit: true } : {}) })
    if (head) { S.heads++; emit('headshot', { e, at }) }
    unitKill = src === 'unit'
    if (e.hp <= 0) kill(e, dir, head ? 'head' : src === 'blast' ? 'blast' : 'shot', by)
    unitKill = false
  }
  // Убрать врага без очков (гибель вместе с боссом, точка проверки).
  function remove(e) { const i = S.enemies.indexOf(e); if (i >= 0) S.enemies.splice(i, 1); if (S.boss === e) S.boss = null; e.hp = 0 }
  // by: союзник героя, подбивший врага (очки и счёт героя не растут).
  function kill(e, dir, why, by) {
    if (!S.enemies.includes(e)) return
    remove(e)
    const quiet = why === 'quiet' || why === 'fuse'
    if (!quiet && !by) {
      S.kills++
      S.combo = S.t - S.lastKill < 2 ? S.combo + 1 : 1
      S.lastKill = S.t
      S.score += e.score + (why === 'head' ? 5 : 0) + Math.min(10, S.combo - 1) * 2
    }
    emit('kill', { e, dir: dir || [0, 0, 0], head: why === 'head', quiet: why === 'quiet', blast: why === 'blast', dmg: e.last, ...(by ? { by } : {}), ...(unitKill ? { unit: true } : {}) })
    if (!quiet) streakOf(e, by, why)
    else if (TEAM && why === 'fuse') TEAM.kill(e, e, why)
    bm.kill(e)
    if (e.role === 'bomber' && why !== 'quiet') later.push({ t: why === 'fuse' ? 0 : 0.1, fn: () => explode(e.x, 0.8, e.z, ROLE_STATS.bomber.blast, 120, e.dmg, 'bomber') })
    if (e.boss) {
      S.shots.length = 0
      emit('bossDead', { e })
      for (const o of S.enemies.slice()) kill(o, [0, 0, 0], 'quiet')
      if (goal.bossDown) goal.bossDown()
    } else if (!quiet && !(TEAM && TEAM.noDrops)) drop(e)
  }
  // Несколько подряд и серия: подбитые героем за 3 с друг от друга, без своей гибели (team-match.js).
  function streakOf(e, by, why) {
    if (TEAM) return TEAM.kill(e, by, why)
    const r = tally.kill({ id: 'h', team: 0 }, { id: e.id, team: 1 }, S.t)
    if (r && r.multi >= 2) emit('multi', { n: r.multi })
    if (r && r.streak) emit('streak', { n: r.streak })
    return r
  }
  function drop(e) {
    const k = B.drops * (e.role !== 'melee' || e.elite ? 1.8 : 1) * (e.mini || e.keeper ? 4 : 1), r = R()
    const finite = guns.list.some((g) => guns.defs[g].reserve !== Infinity)
    if (r < 0.07 * k) S.drops.push({ id: uid++, kind: 'heal', x: e.x, z: e.z, life: 30 })
    else if (r < 0.1 * k) S.drops.push({ id: uid++, kind: 'armor', x: e.x, z: e.z, life: 30 })
    else if (r < 0.22 * k && finite) S.drops.push({ id: uid++, kind: 'ammo', x: e.x, z: e.z, life: 30 })
  }
  // Припасы этапа рядом с точкой at ({ x, z } или герой): аптечка, патроны, оружие этапа.
  function supply(stage, at) {
    const H = at || S.hero, put = (kind, gun, a) => { const p = Wd.near(H.x + Math.cos(a) * 2.2, H.z + Math.sin(a) * 2.2); S.drops.push({ id: uid++, kind, gun, x: p[0], z: p[1], life: 60, supply: true }) }
    if (S.hero.hp < S.hero.max) put('heal', undefined, 0.3)
    if (T.weapons.some((g) => g.reserve !== Infinity)) put('ammo', undefined, 2.4)
    if (S.hero.armor < 50) put('armor', undefined, 4.2)
    if (NADES.stock && S.hero.nades < nadeMax) put('nade', undefined, 5.4)
    for (const g of T.weapons) if (g.from === stage && !guns.list.includes(g.id)) put('gun', g.id, 1.4)
    S.stage = Math.max(S.stage, stage)
    emit('supply', { n: stage })
  }
  function explode(x, y, z, r, dmgFoe, dmgHero, src) {
    emit('explode', { x, y, z, r, src })
    for (const e of S.enemies.slice()) { const d = Math.hypot(e.x - x, e.z - z); if (d < r + e.r) { const dir = [(e.x - x) / (d || 1), 0, (e.z - z) / (d || 1)]; e.kx += dir[0] * 4; e.kz += dir[2] * 4; damage(e, dmgFoe * (1 - 0.5 * d / (r + e.r)), false, [e.x, 1, e.z], dir, '', 'blast') } }
    const H = S.hero, dh = Math.hypot(H.x - x, H.z - z)
    if (dmgHero && dh < r + HERO_R && H.y < y + r) hurt(dmgHero * (1 - 0.45 * dh / (r + HERO_R)), x, z)
    if (TEAM && dmgHero && (src === 'bomber' || src === 'rain')) TEAM.blast(x, z, r, dmgHero)
    const O = S.obj
    if (dmgHero && O && src !== 'barrel' && src !== 'gun' && Math.hypot(O.x - x, O.z - z) < r + O.r) objHurt(dmgHero, x, z)
    for (const b of S.barrels) if (b.alive && Math.hypot(b.x - x, b.z - z) < r + 0.4) boomBarrel(b, 0.15)
  }
  function boomBarrel(b, delay) { if (!b.alive) return; b.alive = false; later.push({ t: delay, fn: () => explode(b.x, 0.6, b.z, 3.4, 130, 28, 'barrel') }) }
  // Урон герою: броня берёт 60 %, пока есть.
  function hurt(dmg, x, z, e) {
    const H = S.hero
    if (S.lost || S.won || H.inv > 0 || H.dead || (TEAM && TEAM.shielded(H))) return false
    let d = dmg
    if (TEAM && TEAM.soak) d = TEAM.soak(H, d, e)
    else if (H.armor > 0) { const a = Math.min(H.armor, d * 0.6); H.armor -= a; d -= a }
    H.hp -= d; S.taken += d; H.inv = 0.04; H.calm = 0
    emit('hurt', { dmg: d, x, z, from: e ? e.id : 0 })
    if (TEAM && e && e.tid) TEAM.dmg(e, H, d)
    // Командная цель: выбитый герой вернётся (genre-fps-team.js), поражения нет.
    if (H.hp <= 0 && TEAM && TEAM.heroDown(e)) return true
    if (H.hp <= 0) { H.hp = 0; S.lost = true; S.why = 'hero'; bm.death(); bm.end(false); emit('lost', { why: 'hero' }) }
    return true
  }
  function objHurt(dmg, x, z) {
    const O = S.obj
    if (!O || O.hp <= 0 || S.lost || S.won) return false
    dmg *= 0.5; O.hp -= dmg; S.objTaken += dmg
    emit('objHit', { dmg, x, z })
    if (O.hp <= 0) { O.hp = 0; S.lost = true; S.why = 'obj'; bm.end(false); emit('objLost', { x: O.x, z: O.z }); emit('lost', { why: 'obj' }) }
    return true
  }
  function win(purge) {
    if (S.won || S.lost) return
    if (purge) for (const o of S.enemies.slice()) kill(o, [0, 0, 0], 'quiet')
    S.won = true; S.score += Math.round(S.hero.hp) * 5 + Math.round(S.hero.armor) * 2 + (S.obj ? Math.round(S.obj.hp) : 0)
    emit('won', { score: S.score }); bm.end(true)
  }
  function lose(why) {
    if (S.won || S.lost) return false
    S.lost = true; S.why = why || 'extra'; bm.end(false)
    emit('lost', { why: S.why })
    return true
  }

  // ---------- снаряды врагов ----------
  // at: точка цели [x, y, z] (по умолчанию грудь героя с упреждением); size: крупнее у тяжёлых.
  function enemyShot(e, at, look, dmg, speed, size = 1) {
    if (TAC_FAST && look === 'bullet' && e.team !== 0 && (!e.tg || e.tg === S.hero) && aimHold(e, S.t, R)) return
    const H = e.tg || S.hero, sp = speed || (TAC_FAST && look === 'bullet' ? 300 : SHOT_SPEED[look]) || 14, ey = eyeOf(e) - 0.1 * e.size
    let tx, ty, tz
    if (at) [tx, ty, tz] = at
    else { const d = Math.hypot(H.x - e.x, H.z - e.z), lead = d / sp * 0.45; tx = H.x + H.vx * lead; ty = H.y + (H.crouch ? 0.8 : 1.2); tz = H.z + H.vz * lead }
    const ox = e.x + Math.sin(-e.face) * 0.5 * e.size, oz = e.z - Math.cos(e.face) * 0.5 * e.size
    let dx = tx - ox, dy = ty - ey, dz = tz - oz
    // взрослый бой: разброс человека (навык, выдержка прицела, бег, рана в руку; genre-fps-tactics.js aimErr)
    const l = Math.hypot(dx, dy, dz) || 1, sp2 = PRO && e.pz && !e.boss ? aimErr(e, H) : 0.05 * (e.elite ? 0.6 : 1)
    // tac bullets are near-instant, so bots lose the misses they used to get from flight time: widen their spread
    const sp3 = TAC_FAST && look === 'bullet' && e.team !== 0 ? sp2 * TAC_BOT_SPREAD : sp2
    dx = dx / l + gauss(R) * sp3; dy = dy / l + gauss(R) * sp3 * 0.6; dz = dz / l + gauss(R) * sp3
    const k = sp / (Math.hypot(dx, dy, dz) || 1)
    addShot(e, ox, ey, oz, dx * k, dy * k, dz * k, dmg, look, size)
    if (TEAM) TEAM.fired(e)
  }
  function addShot(e, x, y, z, vx, vy, vz, dmg, look, size = 1, low) {
    const s = { id: uid++, x, y, z, vx, vy, vz, dmg, look: e.boss ? 'orb' : look, size: e.boss ? Math.max(size, 1.5) : size, life: 4, boss: e.boss, low: !!low, from: e.id, team: e.team === 0 ? 0 : 1, by: e }
    S.shots.push(s)
    emit('enemyShot', { s, e })
    return s
  }
  function bossShot(e) {
    const n = 1 + e.phase, H = S.hero, a0 = yawTo(H.x - e.x, H.z - e.z)
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / (n - 1 || 1) - 0.5) * 0.6, sp = 12, d = Math.hypot(H.x - e.x, H.z - e.z), ey = eyeOf(e) - 0.4 * e.size
      const vy = ((H.y + 1.1) - ey) / Math.max(0.5, d / sp)
      addShot(e, e.x - Math.sin(a) * e.r, ey, e.z - Math.cos(a) * e.r, -Math.sin(a) * sp, vy, -Math.cos(a) * sp, e.dmg * 0.45, 'orb', 1.4)
    }
  }
  // Низкое кольцо: снаряды на высоте 0,45 м расходятся кругом; героя в прыжке не задевают.
  function volley(e) {
    const n = 12 + 4 * e.phase, off = R() * 6.28
    for (let i = 0; i < n; i++) { const a = off + i / n * Math.PI * 2; addShot(e, e.x + Math.cos(a) * e.r, 0.45, e.z + Math.sin(a) * e.r, Math.cos(a) * 8, 0, Math.sin(a) * 8, e.dmg * 0.55, 'orb', 1.2, true) }
    emit('volley', { e, n })
  }
  // Дождь: метки на полу у героя, через 1,2 с взрыв в каждой.
  function rain(e) {
    const H = S.hero, n = 2 + e.phase
    for (let i = 0; i < n; i++) {
      const a = R() * 6.28, rr = i ? 1.8 + R() * 3 : 0, p = Wd.near(H.x + Math.cos(a) * rr, H.z + Math.sin(a) * rr), m = { id: uid++, x: p[0], z: p[1], r: 1.9, t: 1.2 }
      S.marks.push(m)
      emit('telegraph', { e: m, kind: 'rain', r: m.r, time: m.t, mark: true })
    }
    emit('summon', { e, rain: true })
  }
  function summon(e) {
    const id = T.boss.minion
    for (let k = 0; k < 3; k++) { const a = k * 2.1 + R(), p = Wd.near(e.x + Math.cos(a) * 3, e.z + Math.sin(a) * 3); spawn(id, { x: p[0], z: p[1] }, { alert: true }) }
    emit('summon', { e })
  }

  // ---------- герой ----------
  const eye = () => S.hero.y + (S.hero.crouch ? EYE_LOW : EYE)
  const dirOf = (yaw, pitch) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)]
  // Первое, во что упирается луч: стена, ящик, пол, враг (голова или тело), бочка; pierce: сквозь врагов.
  function cast(o, d, range, pierce) {
    let w = Wd.ray(o[0], o[1], o[2], d[0], d[1], d[2], range)
    // Лестницы и пандусы (их нет в сетке): ближе стены — пуля бьёт в них.
    if (solid) { const t = solid.ray(o[0], o[1], o[2], d[0], d[1], d[2], w.t - 0.05); if (t >= 0) w = { t, kind: 'crate', n: solid.rayN ? solid.rayN.slice() : [-d[0], -d[1], -d[2]] } }
    const hits = []
    for (const e of S.enemies) {
      if (Math.hypot(e.x - o[0], e.z - o[2]) > range + 3) continue
      const b = body(e)
      let th, tb
      if (b.bz) {
        // зверь: голова впереди центра, тело — столбы вдоль тела по курсу (как его рисует вид)
        const fx = -Math.sin(e.yaw) * b.s, fz = -Math.cos(e.yaw) * b.s
        th = raySphere(o, d, e.x + fx * b.bz.headF, b.headY, e.z + fz * b.bz.headF, b.headR * 1.15); tb = -1
        for (const c of b.bz.cols) { const t = rayCyl(o, d, e.x + fx * c, e.z + fz * c, b.r, e.y, b.top); if (t >= 0 && (tb < 0 || t < tb)) tb = t }
      } else if (b.mid) {
        // взрослый бой: шар вокруг тела, задет — кости (genre-fps-zones.js); мимо костей — промах
        if (raySphere(o, d, e.x, e.y + b.h * 0.5, e.z, b.h * 0.5 + 0.2 * b.s) < 0) continue
        const z = zoneCast(o, d, e, b, AIM_UP[e.role] && e.vis)
        if (z && z.t < w.t) hits.push({ t: z.t, e, head: z.zone === 'head', zone: z.zone })
        continue
      } else { th = raySphere(o, d, e.x, b.headY, e.z, b.headR * 1.15); tb = rayCyl(o, d, e.x, e.z, b.r, e.y, b.top) }
      let t = -1, head = false
      if (th >= 0 && (tb < 0 || th <= tb + 0.05)) { t = th; head = true } else if (tb >= 0) t = tb
      if (t >= 0 && t < w.t) hits.push({ t, e, head })
    }
    for (const bl of S.barrels) if (bl.alive) { const t = rayCyl(o, d, bl.x, bl.z, 0.45, 0, 1.1); if (t >= 0 && t < w.t) hits.push({ t, barrel: bl }) }
    hits.sort((a, b) => a.t - b.t)
    const out = []
    let end = w.t, endKind = w.kind, n = w.n
    for (const h of hits) {
      if (h.barrel) { end = h.t; endKind = 'barrel'; n = null; out.push(h); break }
      out.push(h)
      if (pierce-- <= 0) { end = h.t; endKind = 'enemy'; n = null; break }
    }
    return { hits: out, end, kind: endKind, n }
  }
  // Враг под прицелом (для автоогня на телефоне и для бота): id или 0.
  function underAim() {
    const o = [S.hero.x, eye(), S.hero.z], d = dirOf(S.hero.yaw, S.hero.pitch), c = cast(o, d, 80, 0)
    const h = c.hits.find((x) => x.e)
    return h ? h.e.id : 0
  }
  function fire(g) {
    const H = S.hero, o = [H.x, eye(), H.z], acc = new Map()
    S.fired++
    if (TEAM) TEAM.fired(H)
    const sp = g.spread * (1 + H.bloom) * (H.moving ? (H.run ? 2.2 : 1.4) : 1) * (H.crouch ? 0.6 : 1) * (H.ground ? 1 : 2.2) * aimSpread(H.ads) * (TAC_FAST ? TAC_STEADY.spread : 1)
    let first = null, any = false
    const ends = []
    for (let p = 0; p < g.pellets; p++) {
      let d = dirOf(H.yaw + gauss(R) * sp, H.pitch + gauss(R) * sp)
      let c = cast(o, d, g.range, g.pierce)
      // tac: a spread ray that clips a wall right beside the eye while the aim line is clear goes along the aim line
      if (TAC_FAST && c.kind === 'wall' && c.end < 3) {
        const d0 = dirOf(H.yaw, H.pitch), c0 = cast(o, d0, g.range, g.pierce)
        if (c0.end > 8) { d = [(d[0] + d0[0] * 3) / 4, (d[1] + d0[1] * 3) / 4, (d[2] + d0[2] * 3) / 4]; c = cast(o, d, g.range, g.pierce) }
      }
      const to = [o[0] + d[0] * c.end, o[1] + d[1] * c.end, o[2] + d[2] * c.end]
      for (const h of c.hits) {
        if (h.barrel) { boomBarrel(h.barrel, 0.05); continue }
        any = true
        const at = [o[0] + d[0] * h.t, o[1] + d[1] * h.t, o[2] + d[2] * h.t], a = acc.get(h.e)
        // взрослый бой: множитель кости (голова ×2..3, руки 0,6, ноги 0,7); зона у врага — самая тяжёлая из дробин
        const dmg = g.dmg * (h.zone ? (h.head ? headMul(g.head) : ZONE_DMG[h.zone]) : h.head ? g.head : 1)
        if (a) { a.dmg += dmg; a.head = a.head || h.head; if (h.zone && ZONE_RANK[h.zone] > ZONE_RANK[a.zone]) a.zone = h.zone } else acc.set(h.e, { dmg, head: h.head, at, dir: d, zone: h.zone || '' })
      }
      if (g.blast) later.push({ t: 0.03, fn: () => explode(to[0] - d[0] * 0.3, Math.max(0.2, to[1]), to[2] - d[2] * 0.3, g.blast, g.dmg * 0.9, 0, 'gun') })
      if (!first) first = to
      ends.push(to)
      if (p < 3 && (c.kind === 'wall' || c.kind === 'crate' || c.kind === 'floor' || c.kind === 'ceil')) emit('impact', { at: to, n: c.n, kind: c.kind })
    }
    if (any) S.hits++
    H.bloom = Math.min(2.5, H.bloom + (TAC_FAST ? TAC_STEADY.bloom : 0.35))
    // Отдача как у Kenney: взгляд подбрасывает вверх и чуть вбок (прицел возвращает игрок).
    const kk = g.kick * aimKick(H.ads) * (TAC_FAST ? TAC_STEADY.kick : 1)
    H.pitch = Math.min(1.35, H.pitch + kk * (0.6 + R() * 0.4)); H.yaw += (R() - 0.5) * kk * 0.6
    emit('shot', { gun: g.id, view: g.view, to: first, ends, kick: g.kick })
    for (const [e, a] of acc) damage(e, a.dmg, a.head, a.at, a.dir, a.zone)
    if (hearT <= 0) { hearT = 0.4; hear() }
  }
  const stab = makeStab({ S: () => S, cast: (...a) => cast(...a), eye: () => eye(), dirOf: (...a) => dirOf(...a), damage: (...a) => damage(...a), emit: (...a) => emit(...a) })
  function stepHero(dt, inp) {
    const H = S.hero
    H.inv = Math.max(0, H.inv - dt)
    H.yaw += inp.dyaw || 0
    H.pitch = Math.max(-1.35, Math.min(1.35, H.pitch + (inp.dpitch || 0)))
    const F = HERO_FEEL, base = T.hero.speed * H.k, want = !!inp.crouch, press = want && !H.crWas, v0 = Math.hypot(H.vx, H.vz)
    H.crWas = want
    // Подкат: присед нажат на бегу. Держится, пока зажат присед, скорость не упала и герой не в долгом полёте.
    if (press && H.ground && !H.slide && v0 > base * F.slide.from) {
      H.slide = true; H.slideAir = 0
      const to = Math.max(v0, base * F.slide.top) / v0
      H.vx *= to; H.vz *= to
      emit('slide', { x: H.x, z: H.z })
    }
    if (H.slide) { H.slideAir = H.ground ? 0 : H.slideAir + dt; if (!want || v0 < base * F.slide.end || H.slideAir > F.slide.air) H.slide = false }
    H.crouch = (want && H.ground) || H.slide
    // Огонь снимает бег сразу; первый выстрел после бега через runOut.
    H.noFire = Math.max(0, H.noFire - dt)
    if (H.run && inp.fire) H.noFire = F.runOut; H.stabKey = TAC_FAST && H.knife && inp.aim; if (H.stabKey) inp = { ...inp, aim: false } // knife: right button stabs, no aim
    // Прицел: держится кнопкой, снят перезарядкой, сменой оружия и подкатом; в прицеле бега нет.
    const aimTo = stepAim(H, inp.aim, guns.reloading >= 0 || guns.swapping || H.slide, dt)
    if (aimTo) emit('aim', { on: aimTo === 'in' })
    H.run = !!inp.run && !H.crouch && !inp.fire && !H.aim
    let ax = inp.ax || 0, ay = inp.ay || 0
    const m = Math.hypot(ax, ay)
    if (m > 1) { ax /= m; ay /= m }
    H.moving = m > 0.1
    const sp = T.hero.speed * H.k * (H.crouch ? 0.5 : H.run ? 1.45 : 1) * aimSpeed(H.ads)
    const fx = -Math.sin(H.yaw), fz = -Math.cos(H.yaw), rx = Math.cos(H.yaw), rz = -Math.sin(H.yaw)
    const tvx = (rx * ax - fx * ay) * sp, tvz = (rz * ax - fz * ay) * sp
    // Как у Kenney: скорость тянется к желаемой (на земле быстро, в воздухе слабее), прыжок, тяжесть.
    // В подкате скорость гаснет трением, ход её не меняет.
    if (H.slide && H.ground) { const s0 = Math.hypot(H.vx, H.vz), q = s0 > 0 ? Math.max(0, s0 - F.slide.fric * dt) / s0 : 0; H.vx *= q; H.vz *= q }
    else if (!H.slide) { const k = Math.min(1, dt * (H.ground ? 10 : 3)); H.vx += (tvx - H.vx) * k; H.vz += (tvz - H.vz) * k }
    // Прыжок: нажатие помнится buffer секунд, после схода с края его ещё можно взять coyote секунд.
    if (inp.jump) H.jbuf = F.buffer
    if (H.ground) H.coy = F.coyote
    if (H.jbuf > 0 && (H.ground || H.coy > 0) && H.vy <= 0.01) {
      H.vy = JUMP; H.ground = false; H.jbuf = 0; H.coy = 0
      if (H.slide) { H.slide = false; H.vx *= 1.06; H.vz *= 1.06 }
      emit('jump', { x: H.x, z: H.z })
    }
    H.jbuf = Math.max(0, H.jbuf - dt)
    if (solid) moveSolid(H, dt)
    else moveGrid(H, dt)
    if (!H.ground) H.coy = Math.max(0, H.coy - dt)
    // Под крышей голова не уходит в потолок (прыжок с ящика).
    if (Wd.roof && H.y > WALL_H - EYE - 0.15) { H.y = WALL_H - EYE - 0.15; H.vy = Math.min(0, H.vy) }
    H.bloom = Math.max(0, H.bloom - dt * 2.2)
    // Передышка: 4 с без урона, здоровье само до 60 %.
    if ((H.calm += dt) > 4 && !T.tac && H.hp < H.max * 0.6) H.hp = Math.min(H.max * 0.6, H.hp + 6 * dt)
    // Оружие через M.guns: темп, обойма, перезарядка, смена.
    const slot = TAC_FAST ? tacKeys(guns, gunOf, inp, H) : inp.slot, kn = TAC_FAST && H.knife, frozen = TAC_FAST && TEAM && TEAM.frozen
    const shots = guns.update(dt, { fire: !kn && !!inp.fire && !S.lost && H.noFire <= 0 && !frozen, reload: !kn && !!inp.reload, next: inp.next || 0, slot })
    if (TAC_FAST) {
      H.knifeCd = Math.max(0, (H.knifeCd || 0) - dt)
      if (kn && (inp.fire || H.stabKey) && !S.lost && H.noFire <= 0 && !frozen && H.knifeCd <= 0) { H.knifeCd = KNIFE.rate; stab() }
    }
    for (let i = 0; i < shots; i++) fire(guns.def)
    if (inp.nade) NADES.throw()
  }
  // Настоящая геометрия (look3d-collide.js, setSolid): капсула героя по полу, ящикам, лестницам и пандусам; двери,
  // бочки и объект по-прежнему сеткой и кругами.
  function moveSolid(H, dt) {
    const vy0 = H.vy, was = H.ground
    solid.move(H, dt, { r: HERO_R, h: H.crouch ? 1.2 : 1.8, grav: GRAV })
    // Сетка держит стены и закрытые двери; ящики уже в геометрии (на верху лестницы сетка не пускала бы на ящик).
    Wd.collide(H, HERO_R, 99, false)
    for (const b of S.barrels) if (b.alive) push(H, b.x, b.z, 0.45 + HERO_R)
    if (S.obj && S.obj.hp > 0) push(H, S.obj.x, S.obj.z, S.obj.r + HERO_R)
    if (H.y < 0) { H.y = 0; if (H.vy < 0) H.vy = 0; H.ground = true }
    if (H.ground) { if (!was && H.air > 0.25) emit('land', { v: -Math.min(vy0, H.vy) }); H.air = 0 } else H.air += dt
  }
  function moveGrid(H, dt) {
    const n = Math.max(1, Math.ceil(Math.hypot(H.vx, H.vz) * dt / 0.25))
    for (let i = 0; i < n; i++) {
      H.x += H.vx * dt / n; H.z += H.vz * dt / n
      Wd.collide(H, HERO_R, H.y, false)
      for (const b of S.barrels) if (b.alive) push(H, b.x, b.z, 0.45 + HERO_R)
      if (S.obj && S.obj.hp > 0) push(H, S.obj.x, S.obj.z, S.obj.r + HERO_R)
    }
    const floor = Wd.floorAt(H.x, H.z, H.y, HERO_R)
    if (!H.ground || H.y > floor + 0.01) {
      H.vy -= GRAV * dt; H.y += H.vy * dt; H.air += dt
      if (H.y <= floor) { const v = -H.vy; H.y = floor; H.vy = 0; H.ground = true; if (H.air > 0.25) emit('land', { v }); H.air = 0 } else H.ground = false
    }
  }
  function push(o, x, z, rr) {
    const dx = o.x - x, dz = o.z - z, d = Math.hypot(dx, dz)
    if (d >= rr) return false
    const k = (rr - d) / (d || 1)
    o.x += (d ? dx : 1) * k; o.z += dz * k
    return true
  }

  // ---------- шаг ----------
  // Тела в сетку соседей (номер тела = номер в списке врагов); тяжёлых (босс, громила) обходят шире.
  function fillCrowd(list) {
    crowd.begin()
    for (const e of list) e.ci = crowd.add(e.x, e.z, e.vx, e.vz, e.r, e.boss || e.role === 'tank' ? 1.6 : 1)
  }
  // Места вокруг героя (раз в 0,25 с): ближний бой, что видит героя рядом. Место за стеной или ящиком закрыто.
  function seats(dt) {
    if ((seatT -= dt) > 0) return
    seatT = 0.25; seatN++
    const H = S.hero
    seated.length = 0
    for (const e of S.enemies) {
      if (e.boss || !SEAT_ROLE[e.role] || !e.alert || !e.vis || e.hp <= 0 || e.st === 'charge' || e.st === 'stun' || (e.tg && e.tg !== H)) { e.slot = -1; continue }
      const dx = e.x - H.x, dz = e.z - H.z, d = Math.hypot(dx, dz)
      if (d > ENGAGE) { e.slot = -1; continue }
      // Удар достаёт с reach от центра героя: кольцо своего радиуса в досягаемости с запасом.
      const q = ringRadius(e.r, HERO_R, ROLE_STATS[e.role].reach - 0.1 - HERO_R, SEATS, 0.75)
      e.sa = Math.atan2(dz, dx); e.sd = d; e.sw = q.hw; e.rho = q.rho; e.seat = seatN
      seated.push(e)
    }
    if (!seated.length) return
    for (let k = 0; k < SEATS; k++) { const a = ring.angle(k); seatOpen[k] = Wd.walkLine(H.x, H.z, H.x + Math.cos(a) * 1.5, H.z + Math.sin(a) * 1.5, 0.3) ? 1 : 0 }
    ring.assign(seated, seatOpen, 3.2)
    waitRings(seated, WAIT)
  }
  // Куда идти врагу у героя: к своему месту (k: доля скорости, 0: на месте) или по внешнему кольцу в ожидании.
  // null: враг не из тех, кто занимает места (идёт как раньше).
  function place(e) {
    if (e.seat !== seatN) return null
    const H = S.hero, dx = e.x - H.x, dz = e.z - H.z, d = Math.hypot(dx, dz), sa = Math.atan2(dz, dx)
    if (e.slot >= 0) {
      ringPoint(sa, d, ring.angle(e.slot), e.rho, SP)
      PLACE.x = H.x + SP[0]; PLACE.z = H.z + SP[1]
      const l = Math.hypot(PLACE.x - e.x, PLACE.z - e.z)
      PLACE.k = l < 0.15 ? 0 : Math.min(1, 0.35 + l / 0.8)
      return PLACE
    }
    const rw = e.wr || WAIT + e.r, a = sa + e.side * 0.3
    PLACE.x = H.x + Math.cos(a) * rw; PLACE.z = H.z + Math.sin(a) * rw
    // Точка ожидания в стене: ждать там, где стоит.
    if (!Wd.walkable(Wd.cellX(PLACE.x), Wd.cellZ(PLACE.z))) { PLACE.x = e.x; PLACE.z = e.z; PLACE.k = 0; return PLACE }
    PLACE.k = d > rw + 1.5 ? 1 : 0.45
    return PLACE
  }
  function stepEnemies(dt) {
    // Союзники героя ходят теми же правилами и в той же толпе (genre-fps-team.js); до боя (отсчёт матча) все стоят.
    const list = S.allies.length ? S.enemies.concat(S.allies) : S.enemies, H = S.hero, hold = TEAM && TEAM.frozen
    fillCrowd(list)
    seats(dt)
    for (let i = list.length - 1; i >= 0; i--) { const e = list[i]; if (e.hp > 0) { if (hold) { e.vx *= 0.8; e.vz *= 0.8 } else think(e, dt, C) } }
    for (const e of list) {
      // Быстрое тело (таран, отдача взрыва) идёт частями: стена держит на каждой, а не только в конце шага.
      const mvx = e.vx + e.kx, mvz = e.vz + e.kz, n = moveSteps(Math.hypot(mvx, mvz), dt), h = dt / n
      for (let i = 1; i < n; i++) { e.x += mvx * h; e.z += mvz * h; if (Wd.collide(e, e.r, 0, true)) e.bump = true }
      e.x += mvx * h; e.z += mvz * h
      const kk = Math.exp(-dt * 9); e.kx *= kk; e.kz *= kk
      let dy = e.face - e.yaw
      while (dy > Math.PI) dy -= Math.PI * 2
      while (dy < -Math.PI) dy += Math.PI * 2
      e.yaw += dy * Math.min(1, dt * 10)
    }
    // Страховка: кто всё же сошёлся, расталкиваются. Пары отбирает genre-steer.js: только те, что рядом.
    fillCrowd(list)
    crowd.pairs((i, j) => {
      const a = list[i], b = list[j], dx = b.x - a.x, dz = b.z - a.z, rr = (a.r + b.r) * 1.05, d2 = dx * dx + dz * dz
      if (d2 >= rr * rr) return
      const d = Math.sqrt(d2) || 0.01, o = (rr - d) / d, wa = a.boss ? 0.1 : b.boss ? 0.9 : 0.5
      a.x -= dx * o * wa; a.z -= dz * o * wa; b.x += dx * o * (1 - wa); b.z += dz * o * (1 - wa)
    })
    for (const e of list) {
      const wall = Wd.collide(e, e.r, 0, true) || !!e.bump
      e.bump = false
      for (const b of S.barrels) if (b.alive) push(e, b.x, b.z, 0.45 + e.r)
      if (S.obj && S.obj.hp > 0) push(e, S.obj.x, S.obj.z, S.obj.r + e.r)
      if (e.st === 'charge' && wall) { e.st = 'stun'; e.t = e.boss ? 2 : 1.2; emit('stun', { e }) }
      const dx = e.x - H.x, dz = e.z - H.z, d = Math.hypot(dx, dz), rr = e.r + HERO_R
      if (d < rr && H.y < 1.2 * e.size) { const o = (rr - d) / (d || 1), heavy = e.boss || e.role === 'tank' ? 0.7 : 0.2; e.x += dx * o * (1 - heavy); e.z += dz * o * (1 - heavy); H.x -= dx * o * heavy; H.z -= dz * o * heavy }
    }
    Wd.collide(H, HERO_R, solid ? 99 : H.y, false)
    // По лестнице и пандусу враг идёт по их верху (сетка для врага их не знает: клетка под ними — пол).
    if (solid) for (const e of list) { const gy = solid.groundAt(e.x, e.z, e.y + 0.7); e.y = gy > 0.02 && gy < e.y + 0.7 ? gy : 0 }
    S.alerted = S.enemies.filter((e) => e.alert).length
  }
  function stepShots(dt) {
    const H = S.hero, O = S.obj, top = H.y + (H.crouch ? 1.2 : 1.8)
    for (let i = S.shots.length - 1; i >= 0; i--) {
      const s = S.shots[i]
      // A fast bullet (the tactical match: no flight time) goes in steps of at most 0.3 m, so it cannot jump a wall or the hero.
      const n = TAC_FAST ? Math.max(1, Math.ceil(Math.hypot(s.vx, s.vy, s.vz) * dt / 0.3)) : 1, h = dt / n
      let gone = false
      for (let k = 0; k < n && !gone; k++) {
      s.x += s.vx * h; s.y += s.vy * h; s.z += s.vz * h; s.life -= h
      gone = s.life <= 0 || s.y < 0
      const c = Wd.code(Wd.cellX(s.x), Wd.cellZ(s.z))
      if (!gone && (c === 1 || ((c === 3 || c === 4) && (Wd.doorAt(Wd.cellX(s.x), Wd.cellZ(s.z)) || { open: 1 }).open < 0.8) || (c === 2 && s.y < CRATE_H))) { gone = true; emit('blocked', { s }) }
      const rr = 0.4 + 0.12 * s.size
      if (!gone && s.team !== 0 && !H.dead && Math.hypot(s.x - H.x, s.z - H.z) < rr && s.y > H.y - 0.1 && s.y < top) { gone = true; if (hurt(s.dmg, s.x - s.vx * 0.1, s.z - s.vz * 0.1, s.by && s.by.tid ? s.by : { id: s.from })) emit('shotHit', { s }) }
      if (!gone && TEAM && TEAM.shotHits(s)) gone = true
      if (!gone && s.team !== 0 && O && O.hp > 0 && Math.hypot(s.x - O.x, s.z - O.z) < O.r + 0.2 && s.y < 2.6) { gone = true; objHurt(s.dmg, s.x, s.z) }
      }
      if (gone) { S.shots.splice(i, 1); emit('shotGone', { s }) }
    }
    for (let i = S.marks.length - 1; i >= 0; i--) { const m = S.marks[i]; if ((m.t -= dt) <= 0) { S.marks.splice(i, 1); explode(m.x, 0.3, m.z, m.r, 0, (T.boss ? T.boss.damage : 20) * B.enemyDamage * 0.9, 'rain') } }
  }
  function stepDrops(dt) {
    const H = S.hero
    for (let i = S.drops.length - 1; i >= 0; i--) {
      const p = S.drops[i]
      p.life -= dt
      if (p.life <= 0) { S.drops.splice(i, 1); emit('dropGone', { p }); continue }
      if (Math.hypot(p.x - H.x, p.z - H.z) > 1.3 || H.y > 1.6) continue
      if (p.kind === 'heal' && H.hp >= H.max) continue
      if (p.kind === 'armor' && H.armor >= 100) continue
      if (p.kind === 'nade' && H.nades >= nadeMax) continue
      if (p.kind === 'ammo' && !guns.list.some((g) => guns.defs[g].reserve !== Infinity && guns.ammo(g).reserve < guns.defs[g].max - guns.defs[g].mag)) continue
      S.drops.splice(i, 1)
      take(p)
    }
  }
  function take(p) {
    const H = S.hero
    if (p.kind === 'heal') H.hp = Math.min(H.max, H.hp + 30)
    if (p.kind === 'armor') H.armor = Math.min(100, H.armor + 50)
    if (p.kind === 'ammo') for (const g of guns.list) guns.add(g, guns.defs[g].mag * 2)
    if (p.kind === 'gun') guns.give(p.gun)
    if (p.kind === 'nade') H.nades = Math.min(nadeMax, H.nades + NADE.pick)
    emit('pickup', { p })
  }

  // Шаг боя: кадр длиннее 1/30 с делится на равные подшаги (бой на слабом телефоне тот же, что на быстром).
  // Ход и удержанные кнопки идут во все подшаги; поворот взгляда и разовые нажатия только в первый.
  function step(dt, inp = {}) {
    ev.length = 0
    dt = Math.min(0.05, Math.max(0, dt || 0))
    const n = subSteps(dt)
    if (n === 1) { stepOnce(dt, inp); return ev }
    const held = { ax: inp.ax, ay: inp.ay, fire: inp.fire, aim: inp.aim, run: inp.run, crouch: inp.crouch, use: inp.use }
    for (let i = 0; i < n; i++) stepOnce(dt / n, i ? held : inp)
    return ev
  }
  function stepOnce(dt, inp) {
    S.t += dt
    hearT -= dt
    for (let i = later.length - 1; i >= 0; i--) { const q = later[i]; q.t -= dt; if (q.t <= 0) { later.splice(i, 1); q.fn() } }
    if (TEAM) inp = TEAM.pre(dt, inp) || inp
    const dead = !!S.hero.dead
    if (!S.lost && !dead) stepHero(dt, S.won ? { dyaw: inp.dyaw, dpitch: inp.dpitch } : inp)
    if (PRO && !S.lost && !dead) hearSteps(S, Wd, alert, dt, stepEar)
    if (Wd.keyHeld !== S.key) { Wd.keyHeld = S.key; Wd.clearFields() }
    Wd.stepDoors(dt, S.hero, S.enemies, S.key, emit)
    stepEnemies(dt)
    if (NADES.stock) NADES.step(dt)
    stepShots(dt)
    if (!S.lost && !dead) stepDrops(dt)
    if (!S.lost) goal.step(dt)
    if (TEAM) TEAM.step(dt)
    S.units.length = 0
    S.units.push(S.hero, ...S.allies, ...S.enemies)
    bm.update(dt)
  }

  // Состояние для бота и Golem.test.state (genre-fps-snap.js): только числа и списки чисел.
  const snapshot = makeSnap({ Wd, GOAL, r: HERO_R, eye: () => eye(), underAim: () => underAim(), get S() { return S }, get guns() { return guns }, get goal() { return goal }, get bm() { return bm }, get nades() { return NADES }, get nadeMax() { return nadeMax }, get team() { return TEAM } })

  // Гранаты героя (genre-fps-nade.js): полёт, отскоки, взрыв с укрытием; люди уходят от упавшей рядом.
  const NADES = makeNades({ T, Wd, emit, get S() { return S }, get solid() { return solid }, eye: () => eye(), damage, hurt, hurtUnit, defOf, barrel: (b, t) => boomBarrel(b, t) })
  const nadeMax = Math.max(NADE.max, T.hero.grenades || 0)
  reset(opt.seed || 1)
  // Для своего кода (genre-fps-extend.js): урон герою и врагу, враг, взрыв, подбор, победа и поражение.
  const ext = {
    hurt: (dmg) => hurt(dmg, S.hero.x, S.hero.z, null),
    damage: (e, dmg) => { const d = [e.x - S.hero.x, 0, e.z - S.hero.z], l = Math.hypot(d[0], d[2]) || 1; damage(e, dmg, false, [e.x, 1, e.z], [d[0] / l, 0, d[2] / l]) },
    // Без точки: в 6 м перед героем (на полу).
    spawn: (id, at) => { const H = S.hero, q = at ? [at.x, at.z] : Wd.near(H.x - Math.sin(H.yaw) * 6, H.z - Math.cos(H.yaw) * 6); return spawn(id, { x: q[0], z: q[1] }, { alert: true }) },
    explode: (x, z, r, dmg) => explode(x, 0.6, z, r, dmg, 0, 'extra'),
    take: (p) => take(p),
    drop: (p) => { const d = { id: uid++, life: 30, ...p }; S.drops.push(d); return d },
    win: () => { const was = S.won; win(false); return !was && S.won },
    lose: (why) => lose(why),
  }
  return {
    T, level: lv, world: Wd, step, snapshot, reset: (seed) => reset(seed), focusNames: names, defOf, gunOf, ext, underAim, body, eye,
    // look3d-collide.js: настоящая геометрия уровня (лестницы, пандусы); null — обратно на сетку.
    setSolid(s) { solid = s || null; if (S) S.hero.ground = true },
    get solid() { return solid },
    focus(name) { if (!names.includes(name)) return false; reset(S ? Math.floor(S.t * 1000) + 3 : 3, name); return true },
    get S() { return S }, get guns() { return guns }, get goal() { return goal }, get meter() { return bm }, get events() { return ev }, nades: NADES, team: TEAM,
  }
}

function mulberry(seed) {
  let s = (seed >>> 0) || 1
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
export { CS }
