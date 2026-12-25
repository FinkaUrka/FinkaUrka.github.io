/*
 * genre-behind-battle.js: игра режима «бой на технике» движка genre-behind.js (mode: 'battle') без DOM и three:
 * танки (лёгкий, средний, тяжёлый, истребитель) и машины с оружием (легковая, грузовик, багги), орудия (пушка,
 * пулемёт, ракеты), броня с лобовой и кормовой проекцией, союзники и враги с ИИ (укрытия, обход, отход, объезд
 * препятствий, выход из застревания), ящики (ремонт, снаряды, рывок), цели: подбить всех, командный бой, захват
 * базы, волны, продержаться. Тот же код в браузере и в тестах на node.
 *
 *   const sim = createBattle(T, arena, { seed })     // T из normalizeTheme, arena из makeArena
 *   sim.step(dt, { gas: -1..1, turn: -1..1 (вправо +), aimYaw, aimPitch, aimAt: [x, y, z]?, fire: держит, boost: нажато })
 *   sim.snapshot()  для бота и Golem.test.state;  sim.ray(from, dir, max)  куда смотрит прицел
 *   sim.ext         для своего кода (genre-behind-extend.js, battleExtend)
 *
 * Оси как у гонки: нос в -z при yaw 0, вперёд (-sin yaw, -cos yaw); башня в мировом угле tYaw, ствол tPitch.
 */
import { rng } from './look3d-base.js'
import { fwd, yawTo, steerTo, waypoint } from './genre-behind-battle-nav.js'
import { makeBattleMatch } from './genre-behind-battle-match.js'
import { faceOf, ricoChance, rollModule, tickModules, fixModules, moduleK, broken, SHELL, SHELLS, SHELL_AMMO, shellFaceK } from './genre-behind-battle-armor.js'
import { CRUSH } from './genre-behind-arena.js'

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
export { fwd, yawTo, steerTo, waypoint }

// Корпус: прочность, скорость (м/с), разгон, поворот корпуса и башни (рад/с), радиус, высота, дуло (высота, вынос),
// дуга башни (0 = кругом), наклон ствола (вниз, вверх), разброс на полном ходу (во сколько раз шире круг).
export const BODY = {
  light: { hp: 320, top: 14, acc: 9, turn: 1.9, tTurn: 1.5, r: 2.3, h: 2.3, my: 2.0, mz: 3.8, arc: 0, track: true, dn: -0.14, up: 0.32, bloom: 3.0 },
  medium: { hp: 480, top: 11.5, acc: 7, turn: 1.3, tTurn: 1.0, r: 2.6, h: 2.6, my: 2.25, mz: 4.4, arc: 0, track: true, dn: -0.14, up: 0.32, bloom: 3.5 },
  heavy: { hp: 760, top: 8.5, acc: 5, turn: 0.8, tTurn: 0.62, r: 2.9, h: 2.9, my: 2.5, mz: 4.9, arc: 0, track: true, dn: -0.12, up: 0.3, bloom: 4.0 },
  destroyer: { hp: 440, top: 10.5, acc: 6, turn: 0.85, tTurn: 0.5, r: 2.6, h: 2.2, my: 1.9, mz: 5.4, arc: 0.3, track: true, dn: -0.1, up: 0.26, bloom: 5.0 },
  car: { hp: 340, top: 21, acc: 11, turn: 1.9, tTurn: 3.2, r: 1.9, h: 1.8, my: 2.05, mz: 1.2, arc: 0, track: false, dn: -0.2, up: 0.4, bloom: 2.6 },
  truck: { hp: 600, top: 14, acc: 7, turn: 1.3, tTurn: 2.2, r: 2.5, h: 2.9, my: 3.05, mz: 1.0, arc: 0, track: false, dn: -0.2, up: 0.4, bloom: 3.0 },
  buggy: { hp: 260, top: 24, acc: 13, turn: 2.2, tTurn: 3.6, r: 1.7, h: 1.6, my: 1.8, mz: 1.0, arc: 0, track: false, dn: -0.22, up: 0.42, bloom: 2.4 },
}
// Орудия: урон, перезарядка (с), скорость снаряда, падение, круг разброса в покое (радиус, рад), сведение (с),
// раскрытие круга после выстрела, дальность, взрыв (радиус, доля урона).
export const GUN = {
  cannon: { dmg: 110, reload: 3.2, speed: 170, g: 5, sigma: 0.0045, aimTime: 1.9, bloomShot: 2.5, range: 260, splash: 3.5, splashK: 0.35 },
  mg: { dmg: 5.5, reload: 3, rate: 0.1, mag: 30, speed: 230, g: 0, sigma: 0.011, aimTime: 0.9, bloomShot: 0.22, range: 120, splash: 0, splashK: 0 },
  rockets: { dmg: 45, reload: 4.6, salvo: 4, every: 0.2, speed: 72, g: 0, sigma: 0.02, aimTime: 1.4, bloomShot: 0.6, range: 170, splash: 4.5, splashK: 0.5, home: 1.1 },
}
// Пушка по классу: урон, перезарядка, круг разброса.
const CANNON = { light: [75, 2.4, 0.006], medium: [110, 3.2, 0.0045], heavy: [160, 4.2, 0.005], destroyer: [220, 4.6, 0.0032], car: [80, 2.6, 0.007], truck: [115, 3.2, 0.006], buggy: [70, 2.4, 0.008] }
const MAX_BLOOM = 12
// Сложность: прочность игрока, урон врагов по нашим, урон игрока, как охотно враги выбирают игрока (меньше = чаще), мастерство ботов (ошибка прицела, упреждение, реакция), как часто думают.
export const LEVEL = {
  easy: { hp: 2.0, dmg: 0.6, pdmg: 1.4, focus: 1.3, skill: 0.3, think: 0.4 },
  normal: { hp: 1.8, dmg: 0.75, pdmg: 1.3, focus: 1.15, skill: 0.55, think: 0.3 },
  hard: { hp: 1.25, dmg: 1.0, pdmg: 1.0, focus: 0.9, skill: 0.82, think: 0.22 },
}
// Случайное по Гауссу (для разброса внутри круга).
function gauss(rnd) { let u = 0; while (u < 1e-9) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()) }
// Дальность боя ИИ по классу и орудию.
const RANGE = { light: 38, medium: 48, heavy: 42, destroyer: 75, car: 32, truck: 40, buggy: 28 }
const SEE = 175
// Обнаружение (как в танковых играх): дальность обзора по классу, маскировка цели (класс; на ходу хуже, кроме лёгкого;
// у дерева или укрытия лучше; после выстрела 3 с почти нет). Команда видит цель, если её видит хоть один свой и между
// ними чисто (стены, дома, камни, холмы). Засвет держится SPOT_KEEP с после потери. Ближе SPOT_MIN видно всегда (с линией).
export const VIEW = { light: 125, medium: 108, heavy: 98, destroyer: 104, car: 112, truck: 96, buggy: 122 }
export const CAMO = { light: 0.32, medium: 0.2, heavy: 0.1, destroyer: 0.36, car: 0.24, truck: 0.1, buggy: 0.34 }
export const SPOT_MIN = 18, SPOT_KEEP = 3
// Дальше всего ИИ стреляет на SEE (цель дальше не выбирается, пушка бьёт до 260, но цели там уже нет).
export const BOT_REACH = SEE
// Дальность отрисовки боя: туман и дальняя плоскость камеры с запасом за BOT_REACH, чтобы никто не стрелял из-за
// края видимого мира (было: туман 32..100 м, камера 112 м при стрельбе на 175). Погода сокращает туман, но не ближе
// BOT_REACH + 40. Одинаково на всех ступенях качества: мир склеен в несколько мешей, дальность почти бесплатна.
const DRAW_FOG = { fog: [70, 230], dust: [100, 260], storm: [110, 280], rain: [120, 290], snow: [120, 290] }
// Большая карта (08.12.2026): туман отодвигается по размеру, видно до другого края (как в танковых играх).
export function drawRange(T, quality) {
  const f0 = DRAW_FOG[T && T.weather] || [150, 320], k = Math.max(1, ((T && T.arena && T.arena.half) || 95) / 95)
  const f = [f0[0] * Math.sqrt(k), f0[1] * k]
  const far = Math.max(f[1], BOT_REACH + 40)
  return { fogNear: f[0], fogFar: far, camFar: far + 20, quality: quality || 'high' }
}

// Характер бота по классу, если тема не задала style: лёгкий разведчик, истребитель снайпер, тяжёлый в упор.
const STYLE_OF = { light: 'scout', destroyer: 'sniper', heavy: 'brawler' }
// Дальность боя по характеру и порог отступления (доля брони; 0: не отступает).
const STYLE = { sniper: { r: 1.12, flee: 0.35, cover: 1.2 }, scout: { r: 0.85, flee: 0.35, cover: 1.8 }, brawler: { r: 0.7, flee: 0, cover: 99 } }
export const bodyOf = (u) => BODY[u.kind === 'tank' ? u.cls : u.kind] || BODY.medium
export function gunOf(u) {
  const g = GUN[u.gun] || GUN.cannon
  if (u.gun !== 'cannon') return g
  const c = CANNON[u.kind === 'tank' ? u.cls : u.kind] || CANNON.medium
  return { ...g, dmg: c[0], reload: c[1], sigma: c[2] }
}
// Радиус круга разброса сейчас (рад): в покое sigma, раскрывается от хода, поворотов и выстрела.
// Сломанное орудие (genre-behind-battle-armor.js) раскрывает круг шире.
export const coneOf = (u) => u.gunDef.sigma * (1 + u.bloom) * ((u.gunT || 0) > 0 ? 1.6 : 1)
// Дуло: высота и вынос по башне.
export function muzzleOf(u) {
  const b = u.body, f = fwd(u.tYaw), cp = Math.cos(u.tPitch)
  return [u.x + f[0] * b.mz * cp, u.y + b.my + Math.sin(u.tPitch) * b.mz, u.z + f[1] * b.mz * cp]
}
// Угол на точку с поправкой на падение снаряда.
export function aimSolve(from, to, gun) {
  const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2], d = Math.hypot(dx, dz)
  const drop = gun.g ? Math.atan((gun.g * d) / (2 * gun.speed * gun.speed)) : 0
  return { yaw: yawTo(dx, dz), pitch: Math.atan2(dy, Math.max(0.1, d)) + drop, d }
}

export function createBattle(T, A, opts = {}) {
  const G = T.goal, LV = LEVEL[T.level] || LEVEL.normal
  let S, rnd, queue, shellId = 0
  // quiet: то, что сделал свой код (ext.*), помечается extra и в его же события не идёт.
  let quiet = false
  const emit = (e) => { if (quiet) e.extra = true; queue.push(e); return e }
  const own = (fn) => (...a) => { quiet = true; try { return fn(...a) } finally { quiet = false } }
  // Командный матч (genre-behind-battle-match.js): лента, помощь, серии во всех целях; время, возвращение, круги
  // захвата, ремонт и задачи ботов только с новыми полями цели.
  const M = makeBattleMatch(T, A, { get S() { return S }, emit: (e) => emit(e), end: (won, why) => end(won, why), revive: (u, at) => revive(u, at), rnd: () => rnd(), player: () => player() })

  const freshAi = () => ({ goal: null, mode: 'hold', target: null, acq: 0, seenT: -9, lx: 0, lz: 0, think: rnd() * 0.3, ex: 0, ey: 0, errT: 0, stuck: 0, stucks: 0, stuckT: -9, unstuck: 0, uTurn: 1, detour: 0, delay: 0, defend: false, gas: 0, turn: 0, react: 0, halt: 0, tvx: 0, tvz: 0, tvOf: null })
  function makeUnit(def, team, role, at, i) {
    const kind = def.kind, cls = def.class || 'medium'
    const u = {
      id: i, team, role, name: def.name || '', kind, cls, gun: def.gun, seed: def.seed || 7 + i, boss: !!def.boss,
      style: role === 'player' ? '' : def.style || (kind === 'tank' ? STYLE_OF[cls] : '') || '',
      color: def.color || (team ? T.teams.them.color : T.teams.us.color),
      x: at.x, z: at.z, y: A.heightAt(at.x, at.z), yaw: at.yaw, speed: 0, turnRate: 0, vx: 0, vz: 0,
      tYaw: at.yaw, tPitch: 0, aimYaw: at.yaw, aimPitch: 0, aimAt: null,
      reload: 0.5, mag: 0, salvo: 0, salvoT: 0, fireT: 0, boostT: 0, boostCd: 0, fastT: 0,
      alive: true, deadT: 0, hitT: -9, lastBy: null, kills: 0, bloom: 2, tRate: 0, pRate: 0, trackT: 0, engineT: 0, turretT: 0, gunT: 0, ready: true,
      shell: 'ap', ammo: { ...SHELL_AMMO },
      ai: role === 'player' ? null : freshAi(),
      side: rnd() < 0.5 ? 1 : -1,
    }
    u.body = bodyOf(u)
    const gun = gunOf(u)
    u.gunDef = gun
    let hp = u.body.hp
    // Один против всех (без союзников): игрок крепче и бьёт сильнее.
    const solo = role === 'player' && !T.allies.length
    if (role === 'player') hp = T.vehicle.hp || Math.round(hp * LV.hp * (solo ? 1.35 : 1))
    else if (role === 'ally') hp = Math.round(hp * 1.2)
    if (u.boss) hp = Math.round(hp * 2.3)
    // Волны и «продержаться»: врагов много и они идут снова, каждый слабее.
    if (role === 'enemy' && (G.type === 'waves' || G.type === 'survive')) hp = Math.round(hp * 0.7)
    u.hp = u.maxHp = hp
    const horde = G.type === 'waves' || G.type === 'survive'
    u.dmgK = role === 'enemy' ? LV.dmg * (u.boss ? 1.3 : 1) * (horde ? 0.8 : 1) : role === 'ally' ? 0.85 : LV.pdmg * (solo ? 1.15 : 1)
    u.mag = gun.mag || 0
    return u
  }

  function reset(seed) {
    rnd = rng((seed || opts.seed || 1) * 7919 + 3)
    queue = []
    shellId = 0
    S = { t: 0, phase: 'count', count: 4, won: false, lost: false, over: false, units: [], shells: [], score: 0, kills: 0, wave: 0, nextWave: 0, base: 0, baseStep: 0, timeLeft: G.type === 'survive' ? G.time : 0, pads: [], respawn: [], extra: [], why: '', endT: 0, pseen: new Set(), seenT: 0, spot: [new Map(), new Map()] }
    const pv = T.vehicle
    const player = makeUnit({ kind: pv.kind, class: pv.class, gun: pv.gun, name: pv.name, seed: pv.seed, color: pv.color || T.teams.us.color }, 0, 'player', A.spawns.us[0], 0)
    S.units.push(player)
    T.allies.forEach((d, i) => S.units.push(makeUnit(d, 0, 'ally', A.spawns.us[1 + i] || A.spawns.us[i % 10], S.units.length)))
    if (G.type === 'waves') spawnWave(1)
    else T.enemies.forEach((d, i) => addEnemy(d, i))
    S.pads = A.pads.map((p, i) => ({ x: p.x, z: p.z, kind: T.pickups[i % T.pickups.length], t: 0 }))
    S.draw = false
    // Сломанные в прошлом бою укрытия на месте.
    if (A.restore) A.restore()
    M.reset()
    return S
  }
  function addEnemy(d, i, at) {
    const p = at || A.spawns.them[i % A.spawns.them.length]
    const u = makeUnit(d, 1, 'enemy', p, S.units.length)
    // Враги выходят не разом: у каждого своя задержка; при захвате часть держит базу.
    u.ai.delay = S.t + (G.type === 'survive' || G.type === 'waves' ? i * 4 : G.type === 'destroy' ? i * 30 + rnd() * 2 : i * 1.6 + rnd() * 2)
    u.ai.defend = G.type === 'capture' && i % 2 === 0
    S.units.push(u)
    return u
  }
  function spawnWave(n) {
    S.wave = n
    const list = T.enemies.filter((e) => !e.boss)
    const base = list.length ? list : T.enemies
    // Волны нарастают: в последней весь список темы (и вожак), в первых меньше.
    const k = Math.max(1, Math.min(8, base.length - (G.waves - n)))
    for (let i = 0; i < k; i++) addEnemy(base[i % base.length], i)
    if (n === G.waves) T.enemies.filter((e) => e.boss).forEach((d, i) => addEnemy(d, k + i))
    emit({ type: 'wave', n, of: G.waves })
  }

  // Возвращение выбитого (матч с respawn): целый, на новом месте, ИИ с чистого листа; life меняет вид машины.
  function revive(u, at) {
    Object.assign(u, { alive: true, wreck: false, hp: u.maxHp, x: at.x, z: at.z, y: A.heightAt(at.x, at.z), yaw: at.yaw, tYaw: at.yaw, aimYaw: at.yaw, tPitch: 0, aimPitch: 0, aimAt: null,
      speed: 0, turnRate: 0, vx: 0, vz: 0, trackT: 0, engineT: 0, turretT: 0, gunT: 0, reload: 1, salvo: 0, ammo: { ...SHELL_AMMO }, mag: u.gunDef.mag || 0, boostT: 0, fastT: 0, bloom: 2, lastBy: null, hitT: -9, fix: 0, life: (u.life || 0) + 1 })
    if (u.ai) Object.assign(u.ai, { goal: null, mode: 'hold', target: null, task: null, nav: null, delay: 0, stuck: 0, unstuck: 0, detour: 0, halt: 0, think: 0 })
  }

  // Свой танк (pov): у хозяина и одному первый, у гостя сети свой по снимку (setPov). Люди сети: role 'player',
  // у каждого human (id игрока) и seat; ввод остальных людей хозяин кладёт в feeds (feed) по id техники.
  let pov = 0, feeds = {}
  const player = () => (S.units[0] && S.units[0].id === pov ? S.units[0] : S.units.find((u) => u.id === pov) || S.units[0])
  const humanAlive = () => S.units.some((u) => u.alive && u.role === 'player')
  const foesOf = (u) => S.units.filter((w) => w.alive && w.team !== u.team)
  const eye = (u) => [u.x, u.y + u.body.my + 0.2, u.z]
  const mid = (u) => [u.x, u.y + u.body.h * 0.55, u.z]
  // Видит ли u технику w: дальность и линия без препятствий (от башни до середины корпуса).
  function sees(u, w) {
    const d = Math.hypot(w.x - u.x, w.z - u.z)
    if (d > SEE) return false
    const e = eye(u)
    return A.blocked(e, mid(w)) < 0 || A.blocked(e, [w.x, w.y + w.body.h * 0.92, w.z]) < 0
  }
  const kindOf = (u) => (u.kind === 'tank' ? u.cls : u.kind)
  // Маскировка w сейчас (0..0,75): класс, ход, укрытие или дерево рядом, недавний выстрел.
  function camoOf(w) {
    let c = CAMO[kindOf(w)] || 0.2
    if (Math.abs(w.speed) > 1.2 && kindOf(w) !== 'light' && w.kind !== 'buggy') c *= 0.55
    let near = 0
    for (const o of A.obstacles) {
      if (!o.cover) continue
      const d = Math.hypot(o.x - w.x, o.z - w.z) - o.r - w.body.r
      if (d > 3) continue
      near = Math.max(near, o.prop === 'tree' || o.prop === 'pine' ? 0.26 : 0.12)
    }
    c += near
    if (S.t - (w.firedT ?? -99) < 3) c *= 0.15
    return Math.min(0.75, c)
  }
  // Засветит ли a технику b прямо сейчас.
  function spots(a, b) {
    const d = Math.hypot(b.x - a.x, b.z - a.z)
    const range = Math.max(SPOT_MIN, (VIEW[kindOf(a)] || 100) * (1 - camoOf(b)))
    return d <= range && sees(a, b)
  }
  // Видна ли w команде team (засвет ещё держится).
  const spotted = (team, w) => (S.spot[team].get(w.id) || -1) > S.t
  function spotStep() {
    for (const a of S.units) {
      if (!a.alive) continue
      for (const b of S.units) {
        if (!b.alive || b.team === a.team) continue
        if (spots(a, b)) S.spot[a.team].set(b.id, S.t + SPOT_KEEP)
      }
    }
    for (const m of S.spot) for (const [id, until] of m) { const w = S.units.find((x) => x.id === id); if (!w || !w.alive || until <= S.t) m.delete(id) }
  }

  // ---------- ход ----------
  function drive(u, gas, turn, boost, h) {
    const b = u.body, fast = u.boostT > 0 ? 1.45 : 1
    // Сбитая гусеница: стоит на месте, корпус поворачивает еле-еле.
    if (u.trackT > 0) { gas = 0; turn *= 0.25 }
    const top = b.top * fast * (u.speedK || 1) * moduleK(u).speed
    const want = gas >= 0 ? gas * top : gas * top * 0.5
    // Тормоз сильнее разгона в 2,2 раза.
    const acc = (want * u.speed < 0 || Math.abs(want) < Math.abs(u.speed) ? b.acc * 2.2 : b.acc) * fast
    u.speed += clamp(want - u.speed, -acc * h, acc * h)
    // Танк поворачивает на месте, машина только на ходу (руль от скорости, задним ходом наоборот).
    const rate = b.track ? b.turn * (1 - Math.min(0.35, Math.abs(u.speed) / top * 0.35)) : b.turn * clamp(Math.abs(u.speed) / 7, 0, 1) * Math.sign(u.speed || 1)
    u.turnRate = -turn * rate
    u.yaw = wrap(u.yaw + u.turnRate * h)
    const f = fwd(u.yaw)
    // Подъём тормозит, спуск разгоняет немного.
    const y0 = A.heightAt(u.x, u.z), y1 = A.heightAt(u.x + f[0] * 2, u.z + f[1] * 2)
    u.speed -= clamp((y1 - y0) / 2, -0.6, 0.6) * 6 * h * Math.sign(u.speed || 0)
    let x = u.x + f[0] * u.speed * h, z = u.z + f[1] * u.speed * h
    let p = A.push(x, z, b.r)
    // Танк давит мелкие укрытия с ходу (тяжёлый и стенку): укрытие ломается, ход чуть падает.
    // Дерево валит любая техника с ходу (машина тоже), ход падает меньше.
    if (p.ob && p.ob.hp0 && (b.track || p.ob.fell) && Math.abs(u.speed) >= (CRUSH[p.ob.prop] || 99) && (p.ob.prop === 'crate' || p.ob.prop === 'barrel' || p.ob.prop === 'log' || p.ob.fell || u.cls === 'heavy')) {
      const tree = !!p.ob.fell
      breakOb(p.ob, 1e6, u, [p.ob.x, p.ob.y + p.ob.h * 0.5, p.ob.z])
      u.speed *= tree ? 0.85 : 0.7
      p = A.push(x, z, b.r)
    }
    // Об стену: отскок с десятой долей скорости (лобовой удар), вскользь просто трение.
    if (p.hit) {
      const into = (x - p.x) * f[0] + (z - p.z) * f[1]
      if (Math.sign(u.speed) * into > 0.02 && Math.abs(u.speed) > 3) u.speed *= -0.1
      else u.speed *= 1 - Math.min(1, 4 * h)
    }
    if (p.hit) { if (Math.abs(u.speed) > 6 && u.role === 'player' && S.t - (u.bumpT || 0) > 0.6) { u.bumpT = S.t; emit({ type: 'bump', u, at: [p.x, u.y + 1, p.z] }) } }
    x = p.x; z = p.z
    // Техника не проезжает сквозь технику: расталкиваются, тяжёлая двигается меньше.
    for (const w of S.units) {
      if (w === u || !w.alive && !w.wreck) continue
      const dx = x - w.x, dz = z - w.z, d = Math.hypot(dx, dz), m = b.r + w.body.r * 0.9
      if (d >= m || d < 1e-6) continue
      const k = w.alive ? u.maxHp / (u.maxHp + w.maxHp) : 0
      x += dx / d * (m - d) * (1 - k * 0.5); z += dz / d * (m - d) * (1 - k * 0.5)
      if (w.alive) { w.x -= dx / d * (m - d) * k * 0.5; w.z -= dz / d * (m - d) * k * 0.5 }
      u.speed *= 0.97
    }
    if (h > 0) { u.vx = (x - u.x) / h; u.vz = (z - u.z) / h }
    // Упёрся: скорость это настоящий ход вдоль носа (иначе газ копит скорость у стены, а техника стоит).
    const real = u.vx * f[0] + u.vz * f[1]
    if (Math.abs(real) < Math.abs(u.speed)) u.speed = real
    u.x = x; u.z = z; u.y = A.heightAt(x, z)
  }
  // Башня догоняет прицел с пределом скорости; у истребителя дуга относительно корпуса.
  // Ствол: 1,5 рад/с, пределы по классу. Скорости поворота идут в разброс.
  function turret(u, h) {
    const b = u.body, y0 = u.tYaw, p0 = u.tPitch
    let want = u.aimYaw
    if (b.arc) { const rel = clamp(wrap(want - u.yaw), -b.arc, b.arc); want = u.yaw + rel }
    // Башня стоит на корпусе: поворот корпуса несёт её, своя скорость (tTurn) добавляется сверху.
    // Медленную башню тяжа и ПТ можно «закрутить», объезжая быстрее, чем она и корпус успевают.
    u.tYaw = wrap(u.tYaw + (u.turnRate || 0) * h)
    const d = wrap(want - u.tYaw), step = b.tTurn * moduleK(u).turret * h
    u.tYaw = wrap(u.tYaw + clamp(d, -step, step))
    if (b.arc) u.tYaw = wrap(u.yaw + clamp(wrap(u.tYaw - u.yaw), -b.arc, b.arc))
    u.tPitch += clamp(clamp(u.aimPitch, b.dn, b.up) - u.tPitch, -1.5 * h, 1.5 * h)
    if (h > 0) { u.tRate = Math.abs(wrap(u.tYaw - y0 - u.turnRate * h)) / h; u.pRate = Math.abs(u.tPitch - p0) / h }
  }
  // Круг разброса: раскрытие от хода = доля полной скорости + 0,33 поворота корпуса + 0,14 поворота башни и ствола,
  // сводится за время сведения; берётся большее из «от хода» и старого, тающего.
  function bloomStep(u, h) {
    const b = u.body, g = u.gunDef
    const move = b.bloom * (Math.min(1, Math.abs(u.speed) / b.top) + 0.33 * Math.abs(u.turnRate) + 0.14 * (u.tRate + u.pRate))
    const settle = Math.min(1, (3 / g.aimTime) * h)
    u.bloom = Math.min(MAX_BLOOM, Math.max(move, u.bloom - u.bloom * settle))
  }

  // ---------- огонь ----------
  function shoot(u) {
    const g = u.gunDef, m = muzzleOf(u)
    // Разброс по Гауссу, σ = половина радиуса круга, не дальше края круга (2σ).
    const R = coneOf(u), sg = R / 2
    let a1 = gauss(rnd) * sg, a2 = gauss(rnd) * sg
    const k = Math.hypot(a1, a2) / (R || 1)
    if (k > 1) { a1 /= k; a2 /= k }
    const ya = u.tYaw + a1, pa = u.tPitch + a2
    u.bloom = Math.min(MAX_BLOOM, u.bloom + g.bloomShot)
    u.firedT = S.t
    u.shots = (u.shots || 0) + 1
    M.fired(u)
    const f = fwd(ya), cp = Math.cos(pa)
    const dir = [f[0] * cp, Math.sin(pa), f[1] * cp]
    // Снаряд пушки танка: выбранный, если ещё есть (he, apcr на счету), иначе бронебойный.
    let sh = ''
    if (shellsOn(u)) {
      sh = u.shell
      if (sh !== 'ap' && !(u.ammo[sh] > 0)) sh = u.shell = 'ap'
      if (sh !== 'ap') u.ammo[sh]--
    }
    const SD = SHELL[sh] || SHELL.ap, sp = g.speed * SD.speed
    const s = { id: ++shellId, team: u.team, by: u, gun: u.gun, shell: sh, x: m[0], y: m[1], z: m[2], vx: dir[0] * sp, vy: dir[1] * sp, vz: dir[2] * sp, life: g.range / sp, dmg: g.dmg * u.dmgK * SD.dmg, at: u.aimAt, tgt: u.ai && u.ai.target }
    S.shells.push(s)
    if (S.shells.length > 160) S.shells.shift()
    emit({ type: 'shot', u, gun: u.gun, at: m, dir, id: s.id })
    return s
  }
  // Выбор снаряда только у пушки танка игрока (тема shells: false выключает).
  const shellsOn = (u) => T.shells !== false && u.role === 'player' && u.kind === 'tank' && u.gun === 'cannon'
  function fireCtl(u, want, h) {
    const g = u.gunDef
    u.reload = Math.max(0, u.reload - h * (u.fastT > 0 ? 1.7 : 1) / moduleK(u).reload)
    if (u.gun === 'rockets' && u.salvo > 0) {
      if ((u.salvoT -= h) <= 0) { shoot(u); u.salvo--; u.salvoT = g.every; if (!u.salvo) u.reload = g.reload }
      return
    }
    if (u.gun === 'mg') {
      if (u.mag <= 0) { if (u.reload <= 0) { u.mag = g.mag; if (u.role === 'player') emit({ type: 'reload', u }) } return }
      if ((u.fireT -= h) > 0 || !want) return
      shoot(u); u.mag--; u.fireT = g.rate
      if (!u.mag) u.reload = g.reload
      return
    }
    if (!want || u.reload > 0) return
    if (u.gun === 'rockets') { u.salvo = g.salvo; u.salvoT = 0; return fireCtl(u, false, 0) }
    shoot(u)
    u.reload = g.reload
    u.ready = false
  }

  // ---------- снаряды ----------
  function hitUnit(s, ax, ay, az, bx, by, bz) {
    let best = null, bt = 2
    for (const w of S.units) {
      if (!w.alive || w.team === s.team) continue
      const r = w.body.r * 0.92, dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz
      const t = L2 > 1e-9 ? clamp(((w.x - ax) * dx + (w.z - az) * dz) / L2, 0, 1) : 0
      const px = ax + dx * t, pz = az + dz * t, py = ay + (by - ay) * t
      if (Math.hypot(px - w.x, pz - w.z) > r) continue
      if (py < w.y - 0.3 || py > w.y + w.body.h + 0.4) continue
      if (t < bt) { bt = t; best = w }
    }
    return best ? { w: best, t: bt } : null
  }
  function damage(w, amount, by, at, dir, o = {}) {
    if (!w.alive || S.over && w.role !== 'player') return 0
    // Щит вернувшегося: снаряд отскакивает.
    if (M.shielded(w)) { emit({ type: 'hit', u: w, by, dmg: 0, at, side: 'shield', from: by ? [by.x, by.z] : null }); return 0 }
    // Броня: в лоб меньше, в корму больше (у машин без разницы).
    // Броня по грани: лоб 0,75, борт 1, корма 1,3; у машин 0,9 / 1 / 1,15. Прямое попадание пушки по танку под очень
    // острым углом к грани уходит в рикошет; в борт иногда сбивает гусеницу на 3 с.
    // Грань, рикошет и поломки: genre-behind-battle-armor.js. modules: false в теме: только сбитая гусеница, как было.
    let side = 'side', k = 1, rico = false, mod = ''
    if (dir) {
      const fc = faceOf(w, dir)
      side = fc.side; k = shellFaceK(w, fc.side, fc.k, o.shell)
      const p = o.direct ? ricoChance(w, fc.face, o.gun, o.shell) : 0
      if (p && rnd() < p) rico = true
      if (w.kind === 'tank' && o.direct && o.gun === 'cannon' && !rico) {
        if (T.modules === false) { if (side === 'side' && rnd() < 0.2) { w.trackT = 3; mod = 'track' } }
        else mod = rollModule(w, side, at ? at[1] : w.y, rnd, { shell: o.shell, player: w.role === 'player' })
        if (mod === 'track') side = 'track'
      }
    }
    if (rico) { emit({ type: 'hit', u: w, by, dmg: 0, at, side: 'ricochet', from: by ? [by.x, by.z] : null }); return 0 }
    const dmg = Math.max(1, Math.round(amount * k * (0.9 + rnd() * 0.2)))
    w.hp = Math.max(0, w.hp - dmg)
    w.hitT = S.t; w.lastBy = by
    // Попали: знает, откуда стреляли (едет туда), но стреляет в ответ, только когда засветит и увидит сам.
    if (w.ai && by && by.alive && !w.ai.target) { w.ai.target = by; w.ai.acq = S.t; w.ai.lx = by.x; w.ai.lz = by.z }
    emit({ type: 'hit', u: w, by, dmg, at, side, from: by ? [by.x, by.z] : null })
    if (mod && mod !== 'track' && w.hp > 0) emit({ type: 'module', u: w, by, m: mod })
    M.damage(w, by, dmg)
    if (w.hp <= 0) kill(w, by)
    return dmg
  }
  function kill(w, by) {
    w.alive = false; w.wreck = true; w.deadT = S.t; w.speed = 0
    if (by) { by.kills++; if (by.role === 'player') { S.kills++; S.score += w.boss ? 300 : 100 } }
    emit({ type: 'kill', u: w, by })
    // Вернётся (матч с respawn): ни поражения, ни победы по подбитым.
    if (M.kill(w, by)) return
    // По сети бой идёт, пока жив хоть один человек; одному подбит свой танк: поражение.
    if (w.role === 'player') return humanAlive() ? undefined : end(false, 'destroyed')
    // «Подбить всех»: на место подбитого выходит следующий из ждущих (не все разом на одного).
    if (G.type === 'destroy' && w.team === 1) {
      const next = S.units.filter((u) => u.alive && u.team === 1 && u.ai.delay > S.t + 8).sort((a, b) => a.ai.delay - b.ai.delay)[0]
      if (next) next.ai.delay = S.t + 8
    }
    if (G.type === 'survive' && w.team === 1) S.respawn.push({ t: S.t + 8, def: T.enemies[S.respawn.length % T.enemies.length] })
    checkWin()
    if (w.team === 1 && !S.over && G.type !== 'survive' && S.units.filter((u) => u.alive && u.team === 1).length === 1 && !(G.type === 'waves' && S.wave < G.waves)) emit({ type: 'last' })
  }
  function explode(s, at, direct) {
    const g0 = GUN[s.gun], SD = SHELL[s.shell]
    const g = SD && SD.splash !== undefined ? { splash: SD.splash, splashK: SD.splashK } : g0
    if (!g.splash) return
    // Осколки не проходят сквозь стену: точка взрыва чуть назад по ходу снаряда, до цели должна быть чистая линия.
    const sp = Math.hypot(s.vx, s.vy, s.vz) || 1, o = [at[0] - s.vx / sp * 0.6, at[1] - s.vy / sp * 0.6 + 0.2, at[2] - s.vz / sp * 0.6]
    for (const w of S.units) {
      if (!w.alive || w === direct || w.team === s.team) continue
      const d = Math.hypot(w.x - at[0], w.z - at[2], (w.y + 1) - at[1])
      if (d >= g.splash + w.body.r * 0.5) continue
      if (A.blocked(o, mid(w)) >= 0 && A.blocked(o, [w.x, w.y + w.body.h * 0.9, w.z]) >= 0) continue
      damage(w, s.dmg * g.splashK * (1 - d / (g.splash + w.body.r)), s.by, at, [w.x - at[0], w.z - at[2]])
    }
  }
  const obHit = { o: null }
  // Урон укрытию; сломалось: событие cover (вид прячет модель, пыль и обломки).
  function breakOb(o, dmg, by, at) {
    if (!A.hurtOb(o, dmg)) return false
    // Дерево падает от того, кто его свалил (снаряд или танк); без него от места удара.
    if (o.fell) {
      const fx = by ? by.x : at ? at[0] : o.x - 1, fz = by ? by.z : at ? at[2] : o.z, dx = o.x - fx, dz = o.z - fz, d = Math.hypot(dx, dz) || 1
      o.fall = [Math.round((dx / d) * 100) / 100, Math.round((dz / d) * 100) / 100]
    }
    emit({ type: 'cover', o, by: by || null, at: at || [o.x, o.y + o.h * 0.5, o.z] })
    return true
  }
  function shells(h) {
    const g0 = GUN
    for (let i = S.shells.length - 1; i >= 0; i--) {
      const s = S.shells[i], g = g0[s.gun]
      // Ракета доворачивает на точку прицела или цель.
      if (g.home) {
        const tp = s.tgt && s.tgt.alive ? mid(s.tgt) : s.at
        if (tp) {
          const sp = Math.hypot(s.vx, s.vy, s.vz), dx = tp[0] - s.x, dy = tp[1] - s.y, dz = tp[2] - s.z, dl = Math.hypot(dx, dy, dz) || 1
          const k = Math.min(1, g.home * h)
          let vx = s.vx / sp + (dx / dl - s.vx / sp) * k, vy = s.vy / sp + (dy / dl - s.vy / sp) * k, vz = s.vz / sp + (dz / dl - s.vz / sp) * k
          const vl = Math.hypot(vx, vy, vz) || 1
          s.vx = vx / vl * sp; s.vy = vy / vl * sp; s.vz = vz / vl * sp
        }
      }
      // Подкалиберный летит прямее.
      s.vy -= g.g * (s.shell === 'apcr' ? 0.5 : 1) * h
      const a = [s.x, s.y, s.z], b = [s.x + s.vx * h, s.y + s.vy * h, s.z + s.vz * h]
      const wt = A.blocked(a, b, obHit), hu = hitUnit(s, a[0], a[1], a[2], b[0], b[1], b[2])
      s.life -= h
      if (hu && (wt < 0 || hu.t <= wt)) {
        const at = [a[0] + (b[0] - a[0]) * hu.t, a[1] + (b[1] - a[1]) * hu.t, a[2] + (b[2] - a[2]) * hu.t]
        damage(hu.w, s.dmg, s.by, at, [s.vx, s.vz], { direct: true, gun: s.gun, shell: s.shell })
        explode(s, at, hu.w)
        emit({ type: 'impact', at, gun: s.gun, kind: 'unit', by: s.by, u: hu.w })
        S.shells.splice(i, 1)
        continue
      }
      if (wt >= 0) {
        const at = [a[0] + (b[0] - a[0]) * wt, a[1] + (b[1] - a[1]) * wt, a[2] + (b[2] - a[2]) * wt]
        // Укрытие под снарядом: пушка и ракеты ломают, пулемёт только царапает.
        const ob = obHit.o
        if (ob && ob.hp0) breakOb(ob, s.dmg * (g.splash ? 1.25 : 0.15) * ((SHELL[s.shell] || SHELL.ap).cover || 1), s.by, at)
        explode(s, at, null)
        emit({ type: 'impact', at, gun: s.gun, kind: at[1] <= A.heightAt(at[0], at[2]) + 0.2 ? 'ground' : 'wall', by: s.by })
        S.shells.splice(i, 1)
        continue
      }
      s.x = b[0]; s.y = b[1]; s.z = b[2]
      if (s.life <= 0) { if (g.splash) emit({ type: 'impact', at: b, gun: s.gun, kind: 'air', by: s.by }); S.shells.splice(i, 1) }
    }
  }

  // ---------- ИИ техники (союзники и враги) ----------
  function think(u) {
    const ai = u.ai
    const foes = foesOf(u)
    let best = null, bs = Infinity
    let bestLos = false
    // Цели только засвеченные командой; своя линия до цели важнее (по ней можно стрелять).
    for (const f of foes) {
      if (!spotted(u.team, f)) continue
      const d = Math.hypot(f.x - u.x, f.z - u.z)
      if (d > SEE) continue
      const los = sees(u, f)
      const sc = d * (f.role === 'player' && u.team === 1 ? LV.focus : 1) * (0.6 + (f.hp / f.maxHp) * 0.4) * (los ? 1 : 1.7) * M.prio(f)
      if (sc < bs) { bs = sc; best = f; bestLos = los }
    }
    if (best) {
      // Новая цель: реакция от 0,4 до 1,8 с по мастерству, затем можно стрелять.
      if (ai.target !== best) { ai.target = best; ai.acq = S.t; ai.react = 0.4 + 1.4 * (1 - skillOf(u)) * (0.7 + rnd() * 0.6); ai.errT = 0 }
      ai.lx = best.x; ai.lz = best.z
      if (bestLos) ai.seenT = S.t
    } else if (ai.target && (!ai.target.alive || S.t - ai.seenT > 6)) ai.target = null
    const t = ai.target, vis = t && S.t - ai.seenT < 0.5
    const SY = STYLE[u.style] || null
    const R = ((u.gun === 'mg' ? 28 : u.gun === 'rockets' ? 40 : 0) || RANGE[u.kind === 'tank' ? u.cls : u.kind] || 40) * (SY ? SY.r : 1)
    const hpK = u.hp / u.maxHp
    ai.back = false; ai.face = null; ai.speed = 1; ai.angle = 0
    // Подлечиться: ящик ремонта рядом, когда мало брони.
    // Лёгкие враги (мастерство ниже 0,5) не уходят чиниться и не отступают: дерутся до конца.
    const wise = u.team === 0 || skillOf(u) >= 0.5
    if (hpK < 0.4 && wise) {
      const pad = S.pads.find((p) => p.kind === 'repair' && p.t <= S.t && Math.hypot(p.x - u.x, p.z - u.z) < 45)
      if (pad) { ai.mode = 'repair'; ai.goal = [pad.x, pad.z]; return }
    }
    // Ещё не вышел: стоит у себя (стреляет, если достанет), пока не подбили его самого.
    if (S.t < ai.delay && u.hp === u.maxHp) { ai.mode = 'hold'; ai.goal = null; ai.face = vis ? t : null; return }
    // Задача матча: к кругу, держать круг (в нём не отступает и не прячется).
    const job = M.job(u, vis ? t : null)
    if (job) { ai.mode = 'task'; ai.goal = job.goal; ai.face = vis ? t : null; return }
    if (ai.defend && !vis) {
      const b = A.bases.them
      ai.mode = 'defend'; ai.goal = Math.hypot(u.x - b.x, u.z - b.z) > 22 ? [b.x + Math.sin(u.id) * 10, b.z + Math.cos(u.id) * 10] : null
      return
    }
    if (vis) {
      const d = Math.hypot(t.x - u.x, t.z - u.z)
      if (hpK < (SY ? SY.flee : 0.28) && wise) {
        const c = A.coverFrom(u.x, u.z, t.x, t.z, 45)
        ai.mode = 'retreat'; ai.goal = c ? [c.x, c.z] : [u.x + (u.x - t.x), u.z + (u.z - t.z)]; return
      }
      // Пушка перезаряжается долго: за укрытие, к концу перезарядки выглянуть.
      if (u.gun !== 'mg' && u.reload > (SY ? SY.cover : 1.8) && u.cls !== 'heavy' && !u.boss) {
        const c = A.coverFrom(u.x, u.z, t.x, t.z, 26)
        if (c) { ai.mode = 'cover'; ai.goal = [c.x, c.z]; ai.speed = 1; return }
      }
      if (d > R + 12) { ai.mode = 'close'; ai.goal = [t.x, t.z]; return }
      if (d < R - 14) { ai.mode = 'back'; ai.back = true; ai.face = t; return }
      // Тяжёлый ставит корпус под углом ~35° к цели (больше рикошетов), истребитель смотрит носом (дуга башни узкая).
      if (u.kind === 'tank' && (u.cls === 'heavy' || u.cls === 'destroyer' || u.style === 'sniper')) { ai.mode = 'stand'; ai.goal = null; ai.face = t; ai.angle = u.cls === 'heavy' ? 0.6 * u.side : 0; return }
      // Обход по кругу вокруг цели.
      const a = Math.atan2(u.x - t.x, u.z - t.z) + u.side * (u.kind === 'tank' ? 0.45 : 0.8)
      ai.mode = 'flank'; ai.goal = [t.x + Math.sin(a) * R, t.z + Math.cos(a) * R]; ai.speed = u.style === 'scout' ? 1 : u.kind === 'tank' && u.cls === 'medium' ? 0.6 : 0.9
      // Разведчик чаще меняет сторону обхода: его труднее поймать в прицел.
      if (rnd() < (u.style === 'scout' ? 0.12 : 0.05)) u.side = -u.side
      return
    }
    if (t) { ai.mode = 'hunt'; ai.goal = [ai.lx, ai.lz]; return }
    // Никого не видно: к ближнему противнику (знаем, куда ехать), у союзников за игроком.
    let near = null, nd = Infinity
    for (const f of foes) { const d = Math.hypot(f.x - u.x, f.z - u.z); if (d < nd) { nd = d; near = f } }
    if (u.role === 'ally' && player().alive && Math.hypot(player().x - u.x, player().z - u.z) > 45) { const p = player(); ai.mode = 'follow'; ai.goal = [p.x + Math.sin(u.id * 2) * 12, p.z + Math.cos(u.id * 2) * 12]; return }
    ai.mode = 'advance'; ai.goal = near ? [near.x + Math.sin(u.id * 1.7) * 18, near.z + Math.cos(u.id * 1.7) * 18] : null
  }
  // Мастерство: враги по сложности, союзники чуть слабее «нормы».
  const skillOf = (u) => (u.team ? LV.skill * (u.boss ? 1.15 : 1) : 0.5)
  // Куда смотрит нос, чтобы цель была перед ним (с углом корпуса), и руль туда.
  const faceTurn = (u, t, angle = 0) => { const d = wrap(yawTo(t.x - u.x, t.z - u.z) + angle - u.yaw); return Math.abs(d) > 0.06 ? clamp(-d * 2.4, -1, 1) : 0 }
  function botStep(u, h) {
    const ai = u.ai, sk = skillOf(u)
    if ((ai.think -= h) <= 0) { ai.think = LV.think * (0.8 + rnd() * 0.4) * (u.team ? 1 : 0.8); think(u) }
    let gas = 0, turn = 0
    if (ai.unstuck > 0) { ai.unstuck -= h; gas = -0.9; turn = ai.uTurn }
    else if (ai.back && ai.face) {
      turn = faceTurn(u, ai.face); gas = -0.7
      const f = fwd(u.yaw)
      if (A.blocked([u.x, u.y + 0.9, u.z], [u.x - f[0] * 8, u.y + 0.9, u.z - f[1] * 8]) >= 0) gas = 0
    } else if (ai.goal) {
      let gx = ai.goal[0], gz = ai.goal[1]
      // Объезд после повторного застревания: цель сдвинута вбок на время.
      if (ai.detour > S.t) { const a = yawTo(gx - u.x, gz - u.z) + 1.2 * u.side, f = fwd(a); gx = u.x + f[0] * 20; gz = u.z + f[1] * 20 }
      const dist = Math.hypot(gx - u.x, gz - u.z)
      const wp = ai.detour > S.t ? [gx, gz] : waypoint(A, u, gx, gz, ai.nav || (ai.nav = {}), S.t)
      const st = steerTo(A, u, wp[0], wp[1], { speed: ai.speed || 1, avoid: S.units, stop: 4, through: wp[0] !== gx || wp[1] !== gz })
      gas = st.gas; turn = st.turn
      if (dist < 5 && ai.face) turn = faceTurn(u, ai.face, ai.angle)
    } else if (ai.face) turn = faceTurn(u, ai.face, ai.angle)
    // Истребитель: цель вне дуги башни, значит доворачивать корпус.
    if (u.body.arc && ai.target && ai.unstuck <= 0 && Math.abs(wrap(u.aimYaw - u.yaw)) > u.body.arc * 0.9) turn = faceTurn(u, ai.target)
    ai.gas = gas; ai.turn = turn
    // Прицел: ошибка 1,6 м·(1−мастерство), новая каждые 1,5 с; упреждение = скорость цели · время полёта · мастерство · 0,9.
    const t = ai.target
    let fire = false
    if (t && t.alive && S.t - ai.seenT < 0.6 && spotted(u.team, t)) {
      const g = u.gunDef, m = muzzleOf(u), d = Math.hypot(t.x - u.x, t.z - u.z), tt = d / g.speed
      if ((ai.errT -= h) <= 0) { ai.errT = 1.5; const e = 1.6 * (1 - sk) * (u.team ? 1 : 0.8); ai.ex = gauss(rnd) * e; ai.ey = gauss(rnd) * e * 0.5 }
      const lead = sk * 0.9
      // Скорость цели глазами бота догоняет настоящую за 0,45..1,1 с: рывок, разворот или «змейка» сбивают упреждение.
      if (ai.tvOf !== t) { ai.tvOf = t; ai.tvx = t.vx; ai.tvz = t.vz }
      const lag = Math.min(1, h / (0.45 + 0.65 * (1 - sk)))
      ai.tvx += (t.vx - ai.tvx) * lag; ai.tvz += (t.vz - ai.tvz) * lag
      const aimP = [t.x + ai.tvx * tt * lead + ai.ex, t.y + t.body.h * 0.5 + ai.ey, t.z + ai.tvz * tt * lead - ai.ex]
      const sol = aimSolve(m, aimP, g)
      u.aimYaw = sol.yaw; u.aimPitch = sol.pitch; u.aimAt = aimP
      const laid = Math.abs(wrap(u.tYaw - u.aimYaw)) < (u.gun === 'mg' ? 0.08 : 0.035)
      const loaded = u.gun === 'mg' ? u.mag > 0 && u.reload <= 0 : u.reload <= 0 && !u.salvo
      // Перед выстрелом: линия огня свободна (ни стены, ни своего), круг свёлся достаточно.
      const clear = laid && loaded && A.blocked(m, [t.x, t.y + t.body.h * 0.5, t.z]) < 0 && !S.units.some((w) => w.alive && w !== u && w.team === u.team && segNear(m, t, w))
      const bloomOk = u.bloom <= (u.gun === 'mg' ? 4 : u.gun === 'rockets' ? 2.2 : 0.65 + 1.2 * (1 - sk))
      fire = clear && bloomOk && S.t - ai.acq > ai.react && d < g.range * 0.95 && ai.mode !== 'hold'
      // Выстрел готов, а круг широкий: притормозить, чтобы свести (стреляет с короткой остановки).
      if (clear && !bloomOk && u.gun !== 'mg' && ai.mode !== 'retreat' && ai.unstuck <= 0) { gas *= 0.15; ai.halt = Math.min(2.5, ai.halt + h) } else ai.halt = 0
      if (ai.halt >= 2.5) fire = clear && S.t - ai.acq > ai.react && ai.mode !== 'hold'
    } else { u.aimYaw = u.yaw; u.aimPitch = 0; u.aimAt = null }
    // Застрял: скорость меньше 30 % заданной 1,2 с: назад с поворотом; второй раз подряд: объезд вбок.
    const top = u.body.top * Math.abs(gas)
    if (Math.abs(gas) > 0.3 && Math.abs(u.speed) < 0.3 * top && ai.unstuck <= 0) {
      if ((ai.stuck += h) > 1.2) {
        ai.stuck = 0; ai.unstuck = 1.1; ai.uTurn = rnd() < 0.5 ? 1 : -1
        ai.stucks = S.t - ai.stuckT < 6 ? ai.stucks + 1 : 1; ai.stuckT = S.t
        // Путь пересчитать сразу; объезд вбок, если пути по сетке нет или застрял трижды (остовы на сетке не отмечены).
        if (ai.nav) { ai.nav.pt = -99; ai.nav.wt = undefined }
        if (ai.stucks >= 2) { u.side = -u.side; if (!ai.nav || !ai.nav.path || ai.stucks >= 3) ai.detour = S.t + 3.5 }
      }
    } else ai.stuck = Math.max(0, ai.stuck - h)
    return { gas, turn, fire }
  }
  // Свой стоит на линии огня от дула до цели.
  function segNear(m, t, w) {
    const dx = t.x - m[0], dz = t.z - m[2], L2 = dx * dx + dz * dz || 1
    const k = ((w.x - m[0]) * dx + (w.z - m[2]) * dz) / L2
    if (k <= 0 || k >= 1) return false
    return Math.hypot(m[0] + dx * k - w.x, m[2] + dz * k - w.z) < w.body.r + 0.5
  }

  // ---------- шаг ----------
  function tickUnits(h, inp0) {
    const pl = player()
    for (const u of S.units) {
      if (!u.alive) continue
      u.boostT = Math.max(0, u.boostT - h); u.boostCd = Math.max(0, u.boostCd - h); u.fastT = Math.max(0, u.fastT - h)
      tickModules(u, h)
      let gas = 0, turn = 0, fire = false
      if (u.role === 'player') {
        const inp = u === pl ? inp0 : feeds[u.id] || {}
        gas = clamp(+inp.gas || 0, -1, 1); turn = clamp(+inp.turn || 0, -1, 1); fire = !!inp.fire
        // Снаряд: inp.shell ap | he | apcr (клавиши 1, 2, 3), если такой есть на счету.
        if (inp.shell && inp.shell !== u.shell && SHELLS.includes(inp.shell) && shellsOn(u) && (inp.shell === 'ap' || u.ammo[inp.shell] > 0)) { u.shell = inp.shell; emit({ type: 'shell', u, shell: inp.shell }) }
        if (typeof inp.aimYaw === 'number' && isFinite(inp.aimYaw)) u.aimYaw = inp.aimYaw
        if (typeof inp.aimPitch === 'number' && isFinite(inp.aimPitch)) u.aimPitch = inp.aimPitch
        u.aimAt = Array.isArray(inp.aimAt) && inp.aimAt.length === 3 ? inp.aimAt : null
        if (inp.boost && u.boostCd <= 0 && S.phase === 'fight') { u.boostT = 2.2; u.boostCd = 7; emit({ type: 'boost', u }) }
        // Истребитель: прицел за краем дуги, а руль отпущен: корпус сам доворачивает за прицелом.
        if (u.body.arc && !turn) { const d = wrap(u.aimYaw - u.yaw); if (Math.abs(d) > u.body.arc) turn = clamp(-(d - Math.sign(d) * u.body.arc) * 3, -1, 1) }
      } else ({ gas, turn, fire } = botStep(u, h))
      if (S.phase !== 'fight') { gas = 0; turn = 0; fire = false }
      if (S.over) { gas = 0; fire = false }
      drive(u, gas, turn, false, h)
      turret(u, h)
      bloomStep(u, h)
      const was = u.reload
      fireCtl(u, fire, h)
      if (u.role === 'player' && was > 0 && u.reload <= 0 && u.gun !== 'mg') emit({ type: 'reload', u })
    }
  }
  function pads() {
    for (const p of S.pads) {
      if (p.t > S.t) continue
      for (const u of S.units) {
        if (!u.alive || Math.hypot(u.x - p.x, u.z - p.z) > u.body.r + 1.6) continue
        const fixed = p.kind === 'repair' && broken(u).length > 0
        give(u, p.kind)
        p.t = S.t + 26
        emit({ type: 'pickup', u, kind: p.kind, at: [p.x, A.heightAt(p.x, p.z) + 1, p.z], fixed })
        break
      }
    }
  }
  function give(u, kind) {
    if (kind === 'repair') { u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * (u.role === 'player' ? 0.35 : 0.25))); fixModules(u) }
    else if (kind === 'ammo') { u.reload = 0; u.fastT = 10; if (u.gunDef.mag) u.mag = u.gunDef.mag; u.ammo = { ...SHELL_AMMO } }
    else if (kind === 'speed') { u.boostT = 4; u.boostCd = 0 }
  }
  function goals(h) {
    if (S.over) return
    if (G.type === 'capture' && !M.on) {
      const b = A.bases.them
      const ours = S.units.some((u) => u.alive && u.team === 0 && Math.hypot(u.x - b.x, u.z - b.z) < b.r)
      const theirs = S.units.some((u) => u.alive && u.team === 1 && Math.hypot(u.x - b.x, u.z - b.z) < b.r)
      if (ours && !theirs) {
        S.base = Math.min(1, S.base + h / G.time)
        const step = Math.floor(S.base * 10)
        if (step > S.baseStep) { S.baseStep = step; emit({ type: 'capture', team: 0, p: Math.round(S.base * 100) / 100 }) }
        if (S.base >= 1) return end(true, 'capture')
      } else if (!ours) { S.base = Math.max(0, S.base - h / (G.time * 2)); S.baseStep = Math.floor(S.base * 10) }
    }
    if (G.type === 'waves' && S.nextWave && S.t >= S.nextWave) { S.nextWave = 0; spawnWave(S.wave + 1) }
    if (G.type === 'survive') {
      S.timeLeft = Math.max(0, S.timeLeft - h)
      for (let i = S.respawn.length - 1; i >= 0; i--) if (S.respawn[i].t <= S.t) { addEnemy(S.respawn[i].def, i + 1).ai.delay = 0; S.respawn.splice(i, 1) }
      if (S.timeLeft <= 0) return end(true, 'time')
    }
  }
  function checkWin() {
    if (S.over) return
    if (S.units.some((u) => u.alive && u.team === 1)) return
    if (G.type === 'survive') return
    if (G.type === 'waves' && S.wave < G.waves) { if (!S.nextWave) S.nextWave = S.t + 4; return }
    end(true, 'destroy')
  }
  function end(won, why) {
    if (S.over) return
    S.over = true; S.won = !!won; S.lost = !won; S.why = why || ''; S.endT = S.t
    emit({ type: won ? 'won' : 'lost', why: S.why })
  }
  function seen() {
    const pl = player()
    spotStep()
    S.pseen = new Set(S.units.filter((w) => w.alive && w.team !== pl.team && spotted(pl.team, w)).map((w) => w.id))
  }
  function tick(h, inp) {
    S.t += h
    if (S.phase === 'count') {
      const n = Math.ceil(S.count - S.t)
      if (n !== S.cn) { S.cn = n; if (n > 0 && n <= 3) emit({ type: 'count', n }) }
      if (S.t >= S.count - 1) { S.phase = 'fight'; emit({ type: 'go' }) }
    }
    tickUnits(h, inp)
    shells(h)
    if (S.phase === 'fight' && !S.over) { pads(); goals(h); M.step(h) }
    if ((S.seenT -= h) <= 0) { S.seenT = 0.2; seen() }
  }
  // Нулевой шаг (замирание мира при попадании, J.hitstop, пауза) не считается: скорости и повороты делятся на h,
  // 0/0 давало NaN в скорости цели, упреждение ботов портило угол башни навсегда, и башня пропадала с экрана
  // (матрица из NaN) после первого же попадания, круг разброса тоже (07.12.2026, найдено на стенде).
  function step(dt, inp = {}) {
    if (dt > 0) {
      const n = Math.max(1, Math.ceil(dt / (1 / 60)))
      const h = Math.min(dt, 0.1) / n
      for (let i = 0; i < n; i++) tick(h, i === 0 ? inp : { ...inp, boost: false })
      for (const u of S.units) heal(u)
    }
    const out = queue
    queue = []
    return out
  }
  // Страховка: число, ставшее не числом, возвращается к спокойному значению, а не тянет за собой остальное.
  function heal(u) {
    const ok = Number.isFinite
    if (!ok(u.vx) || !ok(u.vz)) { u.vx = 0; u.vz = 0 }
    if (!ok(u.tYaw)) u.tYaw = ok(u.yaw) ? u.yaw : 0
    if (!ok(u.tPitch)) u.tPitch = 0
    if (!ok(u.aimYaw)) u.aimYaw = u.tYaw
    if (!ok(u.aimPitch)) u.aimPitch = u.tPitch
    if (!ok(u.tRate)) u.tRate = 0
    if (!ok(u.pRate)) u.pRate = 0
    if (!ok(u.bloom)) u.bloom = u.body.bloom
  }

  // Луч прицела: куда смотрит камера или ствол. { d, at, unit } (unit: техника под прицелом).
  function ray(from, dir, max = 300, skip) {
    const to = [from[0] + dir[0] * max, from[1] + dir[1] * max, from[2] + dir[2] * max]
    const wt = A.blocked(from, to)
    let tEnd = wt >= 0 ? wt : 1, unit = null
    for (const w of S.units) {
      if (w === skip || (!w.alive && !w.wreck)) continue
      const c = mid(w), vx = c[0] - from[0], vy = c[1] - from[1], vz = c[2] - from[2]
      const tp = (vx * dir[0] + vy * dir[1] + vz * dir[2]) / max
      if (tp <= 0 || tp >= tEnd) continue
      const px = from[0] + dir[0] * max * tp, py = from[1] + dir[1] * max * tp, pz = from[2] + dir[2] * max * tp
      if (Math.hypot(px - c[0], pz - c[2]) < w.body.r * 0.95 && Math.abs(py - c[1]) < w.body.h * 0.6) { tEnd = tp; unit = w }
    }
    const d = tEnd * max
    return { d, at: [from[0] + dir[0] * d, from[1] + dir[1] * d, from[2] + dir[2] * d], unit, sky: wt < 0 && !unit }
  }

  function snapshot() {
    const pl = player(), r = (v) => Math.round(v * 100) / 100
    const foes = S.units.filter((u) => u.alive && u.team === 1)
    return {
      mode: 'battle', t: r(S.t), phase: S.phase, won: S.won, lost: S.lost, over: S.over, goal: G.type, why: S.why,
      wave: S.wave, waves: G.waves || 0, base: r(S.base), timeLeft: r(S.timeLeft), kills: S.kills, score: S.score,
      x: r(pl.x), y: r(pl.y), z: r(pl.z), yaw: r(pl.yaw), speed: r(pl.speed), hp: pl.hp, maxHp: pl.maxHp, alive: pl.alive,
      mods: broken(pl), turret: r(pl.tYaw), pitch: r(pl.tPitch), aim: r(pl.aimYaw), bloom: r(pl.bloom), cone: Math.round(coneOf(pl) * 10000) / 10000, reload: r(pl.reload), mag: pl.mag, shell: shellsOn(pl) ? pl.shell : '', ammo: shellsOn(pl) ? { ...pl.ammo } : null, boostCd: r(pl.boostCd), kind: pl.kind, cls: pl.cls, gun: pl.gun,
      enemies: foes.map((u) => [r(u.x), r(u.z), u.hp, S.pseen.has(u.id) ? 1 : 0, r(u.vx), r(u.vz), r(u.y), u.id]),
      allies: S.units.filter((u) => u.alive && u.team === 0 && u.role !== 'player').length,
      mates: S.units.filter((u) => u.alive && u.team === 0 && u.role !== 'player').map((u) => [r(u.x), r(u.z)]),
      enemiesLeft: foes.length,
      pads: S.pads.map((p) => [r(p.x), r(p.z), p.kind, p.t <= S.t ? 1 : 0]),
      balance: { levelTime: r(S.over ? S.endT : S.t), kills: S.kills, deaths: pl.alive ? 0 : 1, hpLeft: pl.hp, win: S.won },
      match: M.on ? M.snap() : null, zones: M.zones().map((z) => [z.label || z.id, r(z.x), r(z.z), z.owner, r(z.progress)]), draw: !!S.draw,
    }
  }

  // Точка проверки: бой у самого конца (остался последний враг, последняя волна, последние 10 с).
  const focusNames = ['last']
  function focus(name) {
    if (!focusNames.includes(name)) return false
    reset(opts.seed || 1)
    S.phase = 'fight'; S.t = S.count
    if (G.type === 'waves') { S.units = S.units.filter((u) => u.team === 0); spawnWave(G.waves) }
    if (G.type === 'survive') S.timeLeft = 10
    else {
      const foes = S.units.filter((u) => u.team === 1)
      foes.slice(1).forEach((u) => { u.alive = false; u.hp = 0 })
      const p = player(), e = foes[0]
      // Последний враг рядом, в поле зрения.
      const a = A.spawns.them[0]
      e.x = clamp(p.x, -A.half + 10, A.half - 10); e.z = p.z - 70; e.y = A.heightAt(e.x, e.z); e.yaw = 0
      const pp = A.push(e.x, e.z, e.body.r); e.x = pp.x; e.z = pp.z
      if (!isFinite(e.x)) { e.x = a.x; e.z = a.z }
      e.ai.delay = 0
    }
    queue = []
    return true
  }

  // Для своего кода (genre-behind-extend.js, battleExtend).
  const ext0 = {
    give(kind) { if (S.over || !player().alive || !['repair', 'ammo', 'speed'].includes(kind)) return false; give(player(), kind); emit({ type: 'pickup', u: player(), kind, at: mid(player()), extra: true }); return true },
    damage(n) { const p = player(); if (S.over || !p.alive) return false; damage(p, n, null, mid(p), null); return true },
    heal(n) { const p = player(); if (S.over || !p.alive) return false; p.hp = Math.min(p.maxHp, p.hp + n); return true },
    spawn(side, at) {
      if (S.over) return -1
      const p = at ? { x: clamp(at.x, -A.half + 6, A.half - 6), z: clamp(at.z, -A.half + 6, A.half - 6), yaw: side === 'ally' ? 0 : Math.PI } : null
      if (side === 'ally') { const d = T.allies[0] || { kind: T.vehicle.kind, class: 'medium', gun: T.vehicle.gun, name: '' }; const u = makeUnit(d, 0, 'ally', p || A.spawns.us[(S.units.length) % 10], S.units.length); S.units.push(u); return u.id }
      const u = addEnemy(T.enemies[0], S.units.length, p); u.ai.delay = 0; return u.id
    },
    speed(k) { player().speedK = k; return k },
    win: () => { if (S.over) return false; end(true, 'extra'); return true },
    lose: () => { if (S.over) return false; end(false, 'extra'); return true },
  }
  const ext = Object.fromEntries(Object.entries(ext0).map(([k, f]) => [k, own(f)]))
  // ---------- сеть (genre-behind-battle-net.js) ----------
  const nextId = () => S.units.reduce((m, u) => Math.max(m, u.id), -1) + 1
  // Человек сети в бой: занимает место союзного бота (та же сторона, то же число техники), нет свободного: новая
  // техника у нашей базы. def: { kind, class, gun, seed, name } его ангара, иначе техника темы.
  function join(key, seat, name, def) {
    const had = S.units.find((u) => u.human === key)
    if (had) return had
    const pv = T.vehicle, d = def && typeof def === 'object' ? def : {}
    const look = { kind: d.kind || pv.kind, class: d.class || pv.class, gun: d.gun || pv.gun, seed: d.seed || pv.seed, name: String(name || d.name || '').slice(0, 16), color: pv.color || T.teams.us.color }
    const slot = S.units.find((u) => u.role === 'ally' && u.alive && !u.human)
    const at = slot ? { x: slot.x, z: slot.z, yaw: slot.yaw } : A.spawns.us[S.units.filter((u) => u.team === 0).length % A.spawns.us.length]
    const u = makeUnit(look, 0, 'player', at, slot ? slot.id : nextId())
    u.human = key; u.seat = seat | 0
    if (slot) S.units[S.units.indexOf(slot)] = u
    else S.units.push(u)
    return u
  }
  // Человек ушёл: его техника дальше воюет ботом.
  function leave(key) {
    const u = S.units.find((w) => w.human === key)
    if (!u || u === player()) return false
    u.human = null; u.role = 'ally'; u.ai = freshAi(); u.dmgK = 0.85
    delete feeds[u.id]
    return true
  }
  // Техника по описанию снимка хозяина (гость): тот же вид и те же числа корпуса и орудия.
  function netUnit(d) {
    const u = makeUnit({ kind: d.kind, class: d.cls, gun: d.gun, seed: d.seed, name: d.name, color: d.color, boss: d.boss }, d.team | 0, d.role, { x: 0, z: 0, yaw: 0 }, d.id)
    if (d.human) { u.human = d.human; u.seat = d.seat | 0 }
    return u
  }
  const sim = {
    get S() { return S }, match: M, arena: A, reset, step, snapshot, focus, focusNames, ray, ext, sees, spotted: (team, w) => spotted(team, w), camoOf: (w) => camoOf(w), get player() { return player() }, muzzleOf, mid,
    join, leave, netUnit, humans: () => S.units.filter((u) => u.role === 'player'),
    feed(map) { feeds = map && typeof map === 'object' ? map : {} },
    setPov(id) { pov = id | 0 },
    get pov() { return pov },
    // Новый хозяин сети (прежний ушёл): бой с последнего снимка, матч (время, очки, круги) с начала.
    adopt() { queue = []; S.pseen = S.pseen || new Set(); S.spot = [new Map(), new Map()]; S.seenT = 0; for (const u of S.units) if (u.role !== 'player' && !u.ai) u.ai = freshAi(); M.reset() },
    get T() { return T },
  }
  reset(opts.seed || 1)
  return sim
}
