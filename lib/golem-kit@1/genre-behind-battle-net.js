/*
 * genre-behind-battle-net.js: бой на технике по сети (mode: 'battle', тема online: { max: 2..4 }), без three и DOM.
 * Дима 08.12.2026: «делай сеть». Люди воюют вместе против ботов: каждый человек садится на место союзного бота.
 *
 *   const ses = makeBattleSession({ T, sim, A, net: Golem.net, again })
 *   ses.start(online)     // flow start({ online }): хозяин начинает бой, гость ждёт мир хозяина
 *   ses.before(dt, inp)   // каждый кадр: у хозяина люди комнаты и их ввод ('adopt', если мир только что принят);
 *                         // у гостя снимок хозяина в бой (sim.S) и события боя для отклика (список)
 *   ses.after(evs, o)     // хозяин после шага боя: события и снимок мира; o.season время года вида
 *
 * Кто что считает. Хозяин комнаты (Golem.net.isHost) шагает весь бой (sim): свой танк, ботов, снаряды, цель,
 * матч. Каждый гость в бою своей техникой (sim.join: место союзного бота, вид из ангара гостя, сообщение btv),
 * его ввод (газ, поворот, огонь, рывок, прицел, снаряд) приходит сообщением bti 20 раз в секунду и сразу по
 * нажатию, хозяин кладёт его в sim.feed. Мир уходит снимком 15 раз в секунду (Golem.net.snapshots): техника
 * (места, углы корпуса и башни, броня, флаги), снаряды, круги, счёт матча, события последних 0,35 с с номером.
 * Редкое (состав техники, сломанные укрытия и упавшие деревья, таблица матча, время года) идёт раз в секунду
 * и сразу после перемены. Гость ничего не считает: снимок раскладывается прямо в его sim.S (та же техника
 * через sim.netUnit), его танк sim.setPov, засвет и матч подменены снимочными; вид и экран рисуют как обычно.
 * Свой танк у гостя по свежему снимку (меньше задержка), остальные сглажены набором.
 * Смена хозяина: новый берёт мир, что у него на экране (последний снимок), и ведёт бой дальше; ушедший
 * хозяин становится ботом. «Играть снова»: новый бой начинает хозяин (просьба гостя bta).
 * Одному и без комнаты сессия молчит: бой тот же, что был.
 */
import { SHELLS } from './genre-behind-battle-armor.js'
import { fwd } from './genre-behind-battle-nav.js'

export const SEAT_COLORS = ['#ffd23f', '#3ad1ff', '#ff6b9a', '#7cf27a']
export const seatColor = (n) => SEAT_COLORS[(((n | 0) % SEAT_COLORS.length) + SEAT_COLORS.length) % SEAT_COLORS.length]
// Поле online для Golem.flow: у боя с online и с net.js на странице, иначе undefined (меню прежнее).
export const battleOnline = (T, net) => (T && T.mode === 'battle' && T.online && net && typeof net.lobby === 'function' && typeof net.snapshots === 'function' ? { max: T.online.max, min: 1 } : undefined)

// AWAY: человек без связи дольше стольких секунд отдаёт технику боту; DEF_WAIT: сколько хозяин ждёт вид
// техники гостя из его ангара, потом сажает на технику темы.
const AWAY = 4, DEF_WAIT = 2000, SNAP_EVERY = 1000 / 15, SLOW_EVERY = 1000, SLOW_HOLD = 500
const IN_EVERY = 1000 / 20, IN_IDLE = 250, IN_STALE = 1000, EV_KEEP = 350, ASK_EVERY = 2000, DEF_EVERY = 1000, MG_GAP = 250
const MAX_SHELLS = 40
const r1 = (v) => Math.round(v * 10) / 10
const r2 = (v) => Math.round(v * 100) / 100
const r3 = (v) => Math.round(v * 1000) / 1000
const fin = (v) => typeof v === 'number' && isFinite(v)
const clamp1 = (v) => (fin(v) ? Math.max(-1, Math.min(1, v)) : 0)
const GUNS = ['cannon', 'mg', 'rockets']
const ROLES = ['player', 'ally', 'enemy']
const MODS = ['track', 'engine', 'turret', 'gun']
const KINDS = ['tank', 'car', 'truck', 'buggy']
const CLASSES = ['light', 'medium', 'heavy', 'destroyer']
// Флаги техники в снимке.
const F_ALIVE = 1, F_WRECK = 2, F_BOOST = 4, F_REPAIR = 8, F_SHIELD = 16, F_SPOT = 32 // засвет стороной t: F_SPOT << t

// ---------- хозяин: снимок ----------

const isUnit = (v) => !!v && typeof v === 'object' && typeof v.id === 'number' && !!v.body && 'team' in v
const isOb = (v) => !!v && typeof v === 'object' && typeof v.id === 'number' && 'hp0' in v && 'prop' in v

function rosterRec(u) {
  const o = { id: u.id, k: u.kind, c: u.cls, g: u.gun, s: u.seed, n: u.name || '', co: u.color, tm: u.team, r: Math.max(0, ROLES.indexOf(u.role)), mx: u.maxHp }
  if (u.boss) o.b = 1
  if (u.human) { o.h = u.human; o.st = u.seat | 0 }
  return o
}
const rosterKey = (S) => S.units.map((u) => u.id + (u.role ? u.role[0] : '') + (u.human || '') + u.kind[0] + u.cls[0] + u.gun[0]).join(',')

function unitRec(u, sim) {
  const M = sim.match
  const o = { id: u.id, x: r1(u.x), z: r1(u.z), yaw: r3(u.yaw), t: { yaw: r3(u.tYaw), pitch: r3(u.tPitch) }, hp: Math.ceil(u.hp) }
  let f = (u.alive ? F_ALIVE : 0) | (u.wreck ? F_WRECK : 0) | (u.boostT > 0 ? F_BOOST : 0) | (u.repairing ? F_REPAIR : 0) | (u.alive && M.shielded(u) ? F_SHIELD : 0)
  if (u.alive) for (const t of [0, 1]) if (u.team !== t && sim.spotted(t, u)) f |= F_SPOT << t
  o.f = f
  if (Math.abs(u.speed) > 0.01) o.sp = r2(u.speed)
  if (Math.abs(u.turnRate || 0) > 0.01) o.tr = r2(u.turnRate)
  if (u.life) o.l = u.life
  if (!u.alive) { o.dt = r1(u.deadT || 0); if (u.lastBy) o.lb = u.lastBy.id }
  // Человеку для его экрана: перезарядка, магазин, снаряды, разброс, рывок, поломки, отсчёт возвращения.
  if (u.role === 'player') {
    o.rl = r2(u.reload); o.bl = r2(u.bloom)
    if (u.mag) o.mg = u.mag
    if (u.salvo) o.sv = u.salvo
    if (u.shell && u.shell !== 'ap') o.sh = SHELLS.indexOf(u.shell)
    o.am = [u.ammo.he | 0, u.ammo.apcr | 0]
    if (u.boostCd > 0) o.bc = r1(u.boostCd)
    if (u.fastT > 0) o.ft = r1(u.fastT)
    if (MODS.some((m) => u[m + 'T'] > 0)) o.md = MODS.map((m) => r1(u[m + 'T'] || 0))
    const w = M.waitOf ? M.waitOf(u) : null
    if (fin(w)) o.w = r1(w)
  }
  return o
}

function shellRec(s) {
  return { id: s.id, x: r1(s.x), y: r1(s.y), z: r1(s.z), vx: r1(s.vx), vy: r1(s.vy), vz: r1(s.vz), g: Math.max(0, GUNS.indexOf(s.gun)), l: r2(s.life) }
}

function zoneRec(z) {
  const o = { id: z.id, label: z.label || '', x: r1(z.x), z: r1(z.z), r: r1(z.r), owner: z.owner, progress: r2(z.progress || 0) }
  if (z.base) o.base = 1
  if (z.flips) o.flips = 1
  if (z.done) o.done = 1
  if (z.contested) o.contested = 1
  if (z.capturing !== null && z.capturing !== undefined) o.capturing = z.capturing
  return o
}

// Мир хозяина в снимок. o: { r номер боя, hs место хозяина, ev события, sl редкое }.
export function packBattle(sim, o = {}) {
  const S = sim.S, M = sim.match
  const w = { v: 1, r: o.r || 0, hs: o.hs | 0, t: r2(S.t), sc: S.score, k: S.kills, rk: o.rk || '' }
  if (S.phase === 'fight') w.ph = 1
  if (S.over) w.ov = 1
  if (S.won) w.won = 1
  if (S.lost) w.lo = 1
  if (S.draw) w.dr = 1
  if (S.why) w.why = S.why
  if (S.wave) w.wv = S.wave
  if (S.timeLeft) w.tl = r1(S.timeLeft)
  if (S.base) w.ba = r2(S.base)
  if (S.over) w.et = r2(S.endT)
  const pn = []
  S.pads.forEach((p, i) => { if (p.t > S.t) pn.push(i) })
  if (pn.length) w.pn = pn
  w.un = S.units.map((u) => unitRec(u, sim))
  w.sh = S.shells.slice(-MAX_SHELLS).map(shellRec)
  const zs = M.zones()
  if (zs.length) w.zs = zs.map(zoneRec)
  if (M.on) {
    const m = M.snap()
    w.ms = { on: 1, limit: m.limit, time: fin(m.time) ? r1(m.time) : null, phase: m.phase, overtime: fin(m.overtime) ? r1(m.overtime) : 0, score: m.score, tickets: m.tickets ? m.tickets.map((x) => Math.ceil(x)) : null, held: m.held }
  }
  if (o.ev && o.ev.length) w.ev = o.ev
  if (o.sl) w.sl = o.sl
  return w
}

// Редкое: состав техники, сломанные укрытия (у дерева куда упало), таблица матча, время года.
export function packSlow(sim, A, o = {}) {
  const S = sim.S, M = sim.match
  const sl = { ro: S.units.map(rosterRec), bk: A.obstacles.filter((b) => b.dead).map((b) => (b.fall ? [b.id, b.fall[0], b.fall[1]] : b.id)) }
  if (M.on) sl.bd = M.board().map((r) => ({ id: r.id, team: r.team, name: r.name, kills: r.kills, deaths: r.deaths, assists: r.assists, damage: r.damage, cap: r.cap, best: r.best }))
  if (o.season) sl.se = o.season
  return sl
}

// ---------- события ----------

function packVal(v, depth) {
  if (v === null || v === undefined) return v
  if (typeof v === 'number') return fin(v) ? r2(v) : 0
  if (typeof v === 'string') return v
  if (typeof v === 'boolean') return v ? 1 : 0
  if (Array.isArray(v)) return depth > 2 ? null : v.map((x) => packVal(x, depth + 1))
  if (isUnit(v)) return { $u: v.id }
  if (isOb(v)) return { $o: v.id }
  return null
}
// Свои поля события id и y заняты номером и видом события в снимке: в снимке они под другими именами.
const RENAME = { id: 'eid', y: 'ey' }, BACK = { eid: 'id', ey: 'y' }
// Событие боя в простые данные: техника и укрытия ссылками ($u, $o), числа с двумя знаками.
export function packEvent(e, id) {
  if (!e || !e.type) return null
  const o = { id, y: e.type }
  for (const k of Object.keys(e)) {
    if (k === 'type' || e[k] === undefined) continue
    const v = packVal(e[k], 0)
    if (v !== null && v !== undefined) o[RENAME[k] || k] = v
  }
  return o
}
// Обратно: ссылки на технику зеркала и укрытия арены; нет такой техники: событие не показывается (null).
export function unpackEvent(d, unitOf, obOf) {
  const e = { type: d.y }
  let lost = false
  const back = (v) => {
    if (Array.isArray(v)) return v.map(back)
    if (v && typeof v === 'object') {
      if ('$u' in v) { const u = unitOf(v.$u); if (!u) lost = true; return u }
      if ('$o' in v) { const o = obOf(v.$o); if (!o) lost = true; return o }
      return null
    }
    return v
  }
  for (const k of Object.keys(d)) {
    if (k === 'id' || k === 'y') continue
    e[BACK[k] || k] = back(d[k])
  }
  if (Array.isArray(e.assist)) e.assist = e.assist.filter(Boolean)
  return lost && (e.u === null || e.o === null || e.victim === null) ? null : e
}

// ---------- гость: снимок в бой ----------

// Мир хозяина прямо в sim.S гостя: та же техника (sim.netUnit по составу), засвет и матч из снимка.
export function makeBattleMirror(T, sim, A) {
  const units = new Map(), sigs = new Map(), shells = new Map(), roster = new Map(), spot = new Map(), waits = new Map()
  const obs = new Map(A.obstacles.map((o) => [o.id, o]))
  let rk = '', zs = [], ms = null, bd = [], season = '', live = false
  const M0 = sim.match, spotted0 = sim.spotted
  const sigOf = (r) => [r.k, r.c, r.g, r.s, r.n, r.co, r.tm, r.r, r.h || '', r.b ? 1 : 0, r.mx].join('|')
  function slow(sl) {
    if (!sl) return
    if (Array.isArray(sl.ro)) { roster.clear(); for (const r of sl.ro) if (r && fin(r.id)) roster.set(r.id, r) }
    if (Array.isArray(sl.bk) && A.setBroken) A.setBroken(sl.bk)
    if (Array.isArray(sl.bd)) bd = sl.bd
    if (typeof sl.se === 'string') season = sl.se
  }
  function unitOf(r) {
    const ro = roster.get(r.id)
    if (!ro) return units.get(r.id) || null
    const sig = sigOf(ro)
    let u = units.get(r.id)
    if (!u || sigs.get(r.id) !== sig) {
      u = sim.netUnit({ id: ro.id, kind: KINDS.includes(ro.k) ? ro.k : 'tank', cls: CLASSES.includes(ro.c) ? ro.c : 'medium', gun: GUNS.includes(ro.g) ? ro.g : 'cannon', seed: ro.s, name: ro.n, color: ro.co, boss: !!ro.b, team: ro.tm | 0, role: ROLES[ro.r] || 'ally', human: ro.h || null, seat: ro.st })
      if (fin(ro.mx)) u.maxHp = ro.mx
      u.ai = null
      u.x = r.x; u.z = r.z
      units.set(r.id, u); sigs.set(r.id, sig)
    }
    return u
  }
  // q: запись этой техники; для своей свежая (без задержки сглаживания), рядом: подтягивается плавно.
  function put(u, q, mine, dt) {
    if (mine && Math.hypot(q.x - u.x, q.z - u.z) < 4) { const k = Math.min(1, (dt || 0.016) * 18); u.x += (q.x - u.x) * k; u.z += (q.z - u.z) * k } else { u.x = q.x; u.z = q.z }
    u.y = A.heightAt(u.x, u.z)
    u.yaw = q.yaw; u.tYaw = q.t ? q.t.yaw : q.yaw; u.tPitch = q.t ? q.t.pitch : 0; u.aimYaw = u.tYaw; u.aimPitch = u.tPitch
    u.speed = q.sp || 0; u.turnRate = q.tr || 0
    const f = fwd(u.yaw); u.vx = f[0] * u.speed; u.vz = f[1] * u.speed
    u.hp = q.hp; u.alive = !!(q.f & F_ALIVE); u.wreck = !!(q.f & F_WRECK); u.boostT = q.f & F_BOOST ? 1 : 0; u.repairing = !!(q.f & F_REPAIR)
    u.life = q.l || 0
    if (!u.alive) { if (fin(q.dt)) u.deadT = q.dt; u.lastBy = fin(q.lb) ? units.get(q.lb) || null : null }
    spot.set(u.id, q.f)
    if (u.role === 'player') {
      u.reload = q.rl || 0; u.bloom = fin(q.bl) ? q.bl : u.bloom; u.mag = q.mg | 0; u.salvo = q.sv | 0
      u.shell = SHELLS[q.sh] || 'ap'; u.ammo = { he: q.am ? q.am[0] | 0 : 0, apcr: q.am ? q.am[1] | 0 : 0 }
      u.boostCd = q.bc || 0; u.fastT = q.ft || 0
      MODS.forEach((m, i) => { u[m + 'T'] = q.md ? q.md[i] || 0 : 0 })
      if (fin(q.w)) waits.set(u.id, q.w); else waits.delete(u.id)
    }
  }
  const match = {
    get on() { return M0.on },
    get respawn() { return M0.respawn },
    zones: () => zs,
    snap: () => { const me = sim.player; return { ...(ms || { on: false, limit: 0, time: null, phase: 'fight', overtime: false, score: [0, 0], tickets: null, held: null }), wait: me && waits.has(me.id) ? waits.get(me.id) : null, shield: !!me && !!((spot.get(me.id) | 0) & F_SHIELD) } },
    board: () => bd.map((r) => ({ ...r, me: r.id === sim.pov })),
    shielded: (u) => !!u && !!((spot.get(u.id) | 0) & F_SHIELD),
    waiting: (u) => !!u && waits.has(u.id),
    waitOf: (u) => (u && waits.has(u.id) ? waits.get(u.id) : null),
    // Гость не шагает бой: остальное молчит.
    reset() {}, step() {}, damage() {}, kill() { return false }, fired() {}, job() { return null }, prio() { return 1 }, requeue() {}, restore() {},
  }
  const spotted = (team, w) => !!w && !!((spot.get(w.id) | 0) & (F_SPOT << team))
  function on() { if (!live) { live = true; sim.match = match; sim.spotted = spotted } }
  function off() { if (live) { live = false; sim.match = M0; sim.spotted = spotted0 } }
  function reset() { units.clear(); sigs.clear(); shells.clear(); roster.clear(); spot.clear(); waits.clear(); rk = ''; zs = []; ms = null; bd = []; season = '' }
  // w: снимок (сглаженный), fresh: последний пришедший (свой танк по нему), me: id своего игрока сети.
  function apply(w, fresh, me, dt) {
    on()
    if (fresh && fresh.sl) slow(fresh.sl)
    if (w.sl && w.sl !== (fresh && fresh.sl)) slow(w.sl)
    rk = w.rk || rk
    const S = sim.S
    S.t = w.t; S.phase = w.ph ? 'fight' : 'count'; S.over = !!w.ov; S.won = !!w.won; S.lost = !!w.lo; S.draw = !!w.dr; S.why = w.why || ''
    S.score = w.sc | 0; S.kills = w.k | 0; S.wave = w.wv | 0; S.timeLeft = w.tl || 0; S.base = w.ba || 0; S.endT = w.et || S.t
    const pn = new Set(w.pn || [])
    S.pads.forEach((p, i) => { p.t = pn.has(i) ? S.t + 99 : 0 })
    const mineId = [...roster.values()].find((r) => r.h && r.h === me)
    const fr = mineId && fresh && Array.isArray(fresh.un) ? fresh.un.find((q) => q.id === mineId.id) : null
    const list = []
    for (const q of w.un || []) {
      const u = unitOf(q)
      if (!u) continue
      const mine = !!mineId && q.id === mineId.id
      put(u, mine && fr ? fr : q, mine && !!fr, dt)
      list.push(u)
    }
    S.units = list
    for (const id of [...units.keys()]) if (!list.some((u) => u.id === id)) { units.delete(id); sigs.delete(id) }
    if (mineId && units.has(mineId.id)) sim.setPov(mineId.id)
    else { const h = list.find((u) => u.role === 'player'); if (h) sim.setPov(h.id) }
    const pl = sim.player
    S.pseen = new Set(list.filter((u) => u.alive && pl && u.team !== pl.team && spotted(pl.team, u)).map((u) => u.id))
    // Снаряды: те же объекты по id (след и дымок вида идут за ними).
    const sh = []
    for (const r of w.sh || []) {
      let s = shells.get(r.id)
      if (!s) { s = { id: r.id, gun: GUNS[r.g] || 'cannon', life: r.l }; shells.set(r.id, s) }
      s.x = r.x; s.y = r.y; s.z = r.z; s.vx = r.vx; s.vy = r.vy; s.vz = r.vz; s.life = r.l
      sh.push(s)
    }
    for (const id of [...shells.keys()]) if (!sh.some((s) => s.id === id)) shells.delete(id)
    S.shells = sh
    zs = (w.zs || []).map((z) => ({ ...z, base: !!z.base, flips: !!z.flips, done: !!z.done, contested: !!z.contested, capturing: fin(z.capturing) ? z.capturing : null }))
    ms = w.ms ? { ...w.ms, on: true } : null
    return !!mineId && units.has(mineId.id)
  }
  return {
    apply, reset, on, off, slow, match,
    unit: (id) => units.get(id) || null,
    ob: (id) => obs.get(id) || null,
    get season() { return season },
    get live() { return live },
    // Матч последнего снимка (новый хозяин продолжает с него).
    matchState: () => ({ ms, zs, bd }),
  }
}

// ---------- ввод гостя ----------

// Ввод своей техники в сообщение хозяину: газ, поворот, огонь (1) и рывок (2), прицел, снаряд (1..3).
export function inputMsg(inp) {
  const m = { g: r2(clamp1(inp.gas)), t: r2(clamp1(inp.turn)), f: (inp.fire ? 1 : 0) | (inp.boost ? 2 : 0) }
  if (fin(inp.aimYaw)) m.y = r3(inp.aimYaw)
  if (fin(inp.aimPitch)) m.p = r3(inp.aimPitch)
  if (Array.isArray(inp.aimAt) && inp.aimAt.length === 3 && inp.aimAt.every(fin)) m.a = inp.aimAt.map(r1)
  if (inp.shell && SHELLS.includes(inp.shell)) m.s = SHELLS.indexOf(inp.shell) + 1
  return m
}
// Вид техники гостя (ангар) для хозяина: только известные значения.
export function cleanDef(v) {
  if (!v || typeof v !== 'object') return null
  const o = {}
  if (KINDS.includes(v.kind)) o.kind = v.kind
  if (CLASSES.includes(v.class)) o.class = v.class
  if (GUNS.includes(v.gun)) o.gun = v.gun
  if (fin(v.seed)) o.seed = Math.max(1, Math.min(1e6, Math.round(v.seed)))
  return Object.keys(o).length ? o : null
}

// ---------- сессия ----------

// net: Golem.net (или заглушка в тестах); again(r): гость просит новый бой (игра решает как); now: часы в мс;
// vehicle(): вид своей техники из ангара (гость шлёт хозяину).
export function makeBattleSession(o) {
  const { T, sim, net, A } = o
  const now = o.now || (() => (globalThis.performance ? performance.now() : Date.now()))
  const mirror = makeBattleMirror(T, sim, A)
  const world = net.snapshots({ rate: 30, delay: 100 })
  const ins = {}, awayT = {}, defs = {}, firstSeen = {}, mgAt = {}
  let online = false, host = true, seat = 0, round = 0, room = '', seq = 1, out = [], pushAt = -1e9, sentAt = -1e9, sent = '', held = 0, heldS = 0
  let fireWas = 0, seen = null, seenKey = null, lastEv = 0, evKey = '', ended = 0, askAt = -1e9, defAt = -1e9, waiting = false, stale = null, joined = false
  let slowAt = -1e9, slowKey = '', slowUntil = -1e9
  const stats = { got: {}, snaps: 0, bytes: 0 }
  const newRound = () => { let r = round; while (r === round) r = 1 + Math.floor(Math.random() * 2e9); return r }

  net.on('bti', (d, from) => {
    if (!online || !net.isHost || !from || !from.id || !d) return
    const g = ins[from.id] || (ins[from.id] = { gas: 0, turn: 0, fire: false, press: 0, shell: '', t: 0 })
    g.gas = clamp1(d.g); g.turn = clamp1(d.t); g.fire = !!(d.f & 1)
    g.y = fin(d.y) ? d.y : undefined; g.p = fin(d.p) ? d.p : undefined
    g.a = Array.isArray(d.a) && d.a.length === 3 && d.a.every(fin) ? d.a.slice(0, 3) : null
    // Нажатия (короткий выстрел, рывок) до шага, который их сыграет: короткий щелчок между сообщениями не теряется.
    g.press |= (d.f | 0) & 3
    if (d.s >= 1 && d.s <= SHELLS.length) g.shell = SHELLS[d.s - 1]
    g.t = now()
  })
  net.on('btv', (d, from) => { if (from && from.id) { const v = cleanDef(d && d.v); if (v) defs[from.id] = v } })
  net.on('bta', (d) => { if (online && net.isHost && o.again) o.again(d && d.r) })

  // Хозяин: люди комнаты в бою (без связи дольше AWAY отдают технику боту), ввод каждого на шаг.
  function members(dt) {
    const S = sim.S, t = now(), here = new Set()
    for (const p of net.players) { awayT[p.id] = p.away ? (awayT[p.id] || 0) + (dt || 0) : 0; if (!p.away || awayT[p.id] < AWAY) here.add(p.id) }
    const me = sim.player
    if (me && me.human !== net.id) { me.human = net.id; me.seat = seat; if (net.me && net.me.name) me.name = String(net.me.name).slice(0, 16) }
    for (const u of S.units.slice()) if (u.human && u.human !== net.id && u.role === 'player' && !here.has(u.human)) sim.leave(u.human)
    if (!S.over) {
      for (const p of net.players) {
        if (p.id === net.id || !here.has(p.id) || p.away || S.units.some((u) => u.human === p.id && u.role === 'player')) continue
        if (!defs[p.id]) { firstSeen[p.id] = firstSeen[p.id] || t; if (t - firstSeen[p.id] < DEF_WAIT) continue }
        sim.join(p.id, p.n | 0, p.name, defs[p.id] || null)
      }
    }
    const map = {}
    for (const u of S.units) {
      if (u.role !== 'player' || !u.human || u.human === net.id) continue
      const g = ins[u.human]
      if (!g || t - g.t > IN_STALE) { map[u.id] = {}; if (g) { g.press = 0; g.shell = '' } continue }
      map[u.id] = { gas: g.gas, turn: g.turn, fire: g.fire || !!(g.press & 1), aimYaw: g.y, aimPitch: g.p, aimAt: g.a, boost: !!(g.press & 2), shell: g.shell }
      g.press = 0; g.shell = ''
    }
    sim.feed(map)
  }
  // Стал хозяином: бой с того мира, что был на экране (снимок прежнего хозяина), дальше считаю сам.
  function adopt() {
    const S = sim.S
    const fromMirror = mirror.live && S.units.length && round
    mirror.off()
    if (fromMirror) {
      S.shells = []
      for (const u of S.units) { u.ai = null; if (u.human === net.id) { u.role = 'player' } }
      const was = mirror.matchState()
      sim.adopt()
      if (sim.match.restore) sim.match.restore(was)
      const mine = S.units.find((u) => u.human === net.id)
      if (mine) sim.setPov(mine.id)
      // Выбитые в матче с возвращением снова в очереди; волна, что ждала, придёт.
      for (const u of S.units) if (!u.alive && sim.match.requeue) sim.match.requeue(u)
      const G = T.goal
      if (G.type === 'waves' && S.wave < G.waves && !S.units.some((u) => u.alive && u.team === 1)) S.nextWave = S.t + 4
      seq = Math.max(seq, lastEv + 1)
    } else { round = newRound(); sim.setPov(0); sim.reset(1 + Math.floor(Math.random() * 1e6)) }
    out = []; pushAt = -1e9; slowAt = -1e9
    return 'adopt'
  }
  function sendInput(inp) {
    const m = inputMsg(inp), t = now()
    // Огонь нажали (не держат): сразу хозяину, даже если отпустили до следующего сообщения.
    if ((m.f & 1) && !fireWas) held |= 1
    fireWas = m.f & 1
    held |= m.f & 2
    if (m.s) heldS = m.s
    const press = held || heldS
    const key = m.g + ',' + m.t + ',' + (m.f & 1) + ',' + r2(m.y || 0) + ',' + r2(m.p || 0)
    if (!press && !(key !== sent && t - sentAt >= IN_EVERY) && t - sentAt < IN_IDLE) return
    m.f = m.f | held
    if (heldS) m.s = heldS
    if (net.send('bti', m, net.hostId)) { held = 0; heldS = 0; sentAt = t; sent = key }
  }
  function sendDef() {
    if (joined || !o.vehicle || now() - defAt < DEF_EVERY) return
    defAt = now()
    const v = cleanDef(o.vehicle())
    if (v) net.send('btv', { v }, net.hostId)
  }
  function guest(dt, inp) {
    sendInput(inp)
    sendDef()
    const fresh = world.latest()
    if (fresh && fresh !== seenKey) { seenKey = fresh; seen = fresh }
    if (stale && fresh !== stale) stale = null
    const w = stale ? null : world.get()
    if (!w || (ended && w.r === ended)) { waiting = !stale; askAgain(); return [] }
    if (w.r !== round) { round = w.r; mirror.reset(); lastEv = 0; joined = false; if (ended && w.r !== ended) ended = 0 }
    joined = mirror.apply(w, fresh && fresh.r === w.r ? fresh : null, net.id, dt)
    waiting = !joined
    const evs = [], key = w.r + ':' + w.hs
    if (key !== evKey) { evKey = key; lastEv = 0 }
    for (const d of w.ev || []) {
      if (!d || !(d.id > lastEv)) continue
      lastEv = d.id
      const e = unpackEvent(d, mirror.unit, mirror.ob)
      if (e) { evs.push(e); stats.got[d.y] = (stats.got[d.y] || 0) + 1 }
    }
    return evs
  }
  function askAgain() {
    if (!ended || now() - askAt < ASK_EVERY) return
    askAt = now()
    net.send('bta', { r: ended }, net.hostId)
  }
  // Частые события ботов, которых гостю мало видно, реже: пулемёт бота не чаще 4 раз в секунду, мелкие попадания
  // по ботам от ботов не идут.
  function worth(e, t) {
    const human = (x) => !!x && x.role === 'player'
    if ((e.type === 'shot' || e.type === 'impact') && e.gun === 'mg' && !human(e.u) && !human(e.by)) {
      const k = e.type + ((e.u || e.by || {}).id ?? -1)
      if (t - (mgAt[k] || -1e9) < MG_GAP) return false
      mgAt[k] = t
    }
    if (e.type === 'hit' && !human(e.u) && !human(e.by) && e.dmg < 15 && e.side !== 'ricochet') return false
    return true
  }

  return {
    mirror, world, stats,
    get online() { return online },
    get host() { return !online || host },
    get seat() { return seat },
    get round() { return round },
    get waiting() { return online && !host && waiting },
    get season() { return online && !host ? mirror.season : '' },
    start(on) {
      online = !!(on && net.online)
      const code = online ? String(net.room || '') : ''
      if (code !== room) { room = code; ended = 0; round = 0 }
      seat = online && net.me ? net.me.n | 0 : 0
      host = !online || net.isHost
      out = []; pushAt = -1e9; slowAt = -1e9; waiting = false; joined = false
      sim.setPov(0)
      if (online && host) { round = newRound(); mirror.off() }
      if (online && !host) { mirror.reset(); askAt = -1e9; defAt = -1e9; askAgain() }
      if (!online) mirror.off()
      return host
    },
    stop() { online = false; host = true; ended = 0; mirror.off(); sim.setPov(0); sim.feed({}) },
    before(dt, inp) {
      if (!online) return null
      const was = host
      host = net.isHost
      if (host && !was) { seat = net.me ? net.me.n | 0 : seat; const r = adopt(); members(dt); return r }
      // Отдал хозяйство: свой мир на экране, пока не придёт снимок нового хозяина.
      if (!host && was) { mirror.reset(); lastEv = 0; evKey = ''; stale = world.latest(); joined = false }
      if (host) { members(dt); return null }
      return guest(dt, inp)
    },
    after(evs, x = {}) {
      if (!online || !host) return null
      const t = now()
      for (const e of evs || []) {
        if (!worth(e, t)) continue
        const d = packEvent(e, seq)
        if (d) { seq++; out.push({ t, d }) }
      }
      while (out.length && t - out[0].t > EV_KEEP) out.shift()
      if (t - pushAt < SNAP_EVERY) return null
      pushAt = t
      const rk = rosterKey(sim.S), key = rk + '|' + A.obstacles.reduce((n, b) => n + (b.dead ? 1 : 0), 0) + '|' + (x.season || '')
      if (key !== slowKey) { slowKey = key; slowUntil = t + SLOW_HOLD }
      let sl = null
      if (t < slowUntil || t - slowAt >= SLOW_EVERY) { sl = packSlow(sim, A, x); slowAt = t }
      const w = packBattle(sim, { r: round, hs: seat, rk, ev: out.map((q) => q.d), sl })
      world.push(w)
      stats.snaps++
      if (stats.snaps % 30 === 1) stats.bytes = JSON.stringify(w).length
      return w
    },
    finished() { if (online) ended = round },
    fresh() { const w = online && !net.isHost ? world.latest() : null; return !!(w && ended && w.r !== ended) },
  }
}
