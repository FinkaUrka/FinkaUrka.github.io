/*
 * genre-topdown-net.js: совместная игра по сети у движка genre-topdown.js (тема с online: { max: 2..4 }), без
 * three и DOM. Дима 27.11.2026: в бесплатной игре человек включает «По сети», игра сразу с меню комнат.
 *
 *   const ses = makeSession({ T, sim, net: Golem.net, again })   // net.js набора: комнаты, ввод, снимки
 *   ses.start(online)   // flow start({ online }): хозяин начинает бой, гость ждёт мир хозяина
 *   ses.before(dt, inp) // каждый шаг: роль, игроки комнаты, ввод; гостю события хозяина для отклика
 *   ses.after(evs)      // хозяин после шага боя: события и снимок мира
 *
 * Кто что считает. Хозяин комнаты (Golem.net.isHost) считает весь мир (sim: враги, волны, босс, предметы, цель)
 * для героя каждого игрока из Golem.net.players: герой места n, ввод остальных приходит сообщением tdi
 * (оси, огонь, рывок, удар, прицел) 20 раз в секунду и сразу по нажатию. Мир уходит снимком (packWorld) 15 раз в
 * секунду через Golem.net.snapshots(): числа с двумя знаками, списки с id (набор сводит их по id и сглаживает
 * x, z и углы a), события боя последних 0,35 с с номером (гость проигрывает каждое один раз: вспышки, звук,
 * надписи). Гость ничего не считает: зеркало (makeMirror) раскладывает снимок в тот же вид состояния, что у
 * боя (S, goal, guns), и тот же вид и экран рисуют его. Свой герой у гостя по свежему снимку (меньше задержка).
 * Смена хозяина: новый берёт последний снимок прежнего (sim.restore) и считает дальше; цель продолжает с того
 * же места (save() цели в снимке). «Играть снова»: новый бой начинает хозяин (просьба гостя tda).
 * Одному и без комнаты сессия молчит: бой тот же, что был.
 */
import { ST_CODE, RESPAWN } from './genre-topdown-sim.js'
import { ROLE_STATS, BOSS_STATS } from './genre-topdown-theme.js'

// Цвета мест: те же, что у точек игроков в лобби net.js.
export const SEAT_COLORS = ['#ffd23f', '#3ad1ff', '#ff6b9a', '#7cf27a']
export const seatColor = (n) => SEAT_COLORS[(n | 0) % SEAT_COLORS.length]
export const NET_TEXTS = {
  ru: { down: 'Выбыл', back: 'Вернёшься через {t}', wait: 'Ждём хозяина комнаты', you: 'вы', revive: 'Снова в бою', join: '{name} в игре', leave: '{name} вышел', mate: '{name} выбыл' },
  en: { down: 'Down', back: 'Back in {t}', wait: 'Waiting for the room host', you: 'you', revive: 'Back in the fight', join: '{name} joined', leave: '{name} left', mate: '{name} is down' },
  pt: { down: 'Fora', back: 'Volta em {t}', wait: 'Aguardando o anfitrião', you: 'você', revive: 'De volta à luta', join: '{name} entrou', leave: '{name} saiu', mate: '{name} caiu' },
}
// Поле online для Golem.flow: у темы с online и с net.js на странице (Golem.net.lobby), иначе null: меню прежнее.
export const flowOnline = (T, net) => (T && T.online && net && typeof net.lobby === 'function' ? { max: T.online.max, min: 1 } : null)
export const netText = (lang, k) => (NET_TEXTS[lang] || NET_TEXTS.en)[k] || NET_TEXTS.en[k] || k

// Вид героя места n: тот же герой темы, одежда (и плащ) цвета места; у своих деталей самая крупная деталь.
export function seatLook(look, n) {
  const c = seatColor(n)
  return { ...look, color: c, ...(look && look.cape ? { cape: c } : {}) }
}
export function seatModel(model, n) {
  if (!Array.isArray(model) || !model.length) return model
  let big = 0, bv = -1
  model.forEach((p, i) => { const v = p[2][0] * p[2][1] * p[2][2]; if (v > bv && !p[5]) { bv = v; big = i } })
  return model.map((p, i) => (i === big ? [p[0], seatColor(n), p[2], p[3], p[4], p[5]] : p))
}

// AWAY: игрок без связи дольше стольких секунд выходит из боя (сервер держит его место 20 с, герой стоял бы под
// ударами); вернулся: встаёт снова.
const AWAY = 4, SNAP_EVERY = 1000 / 15, IN_EVERY = 1000 / 20, IN_IDLE = 250, IN_STALE = 1000, EV_KEEP = 350, ASK_EVERY = 2000
const r2 = (v) => Math.round(v * 100) / 100
const fin = (v) => typeof v === 'number' && isFinite(v)
const ST_NAME = Object.fromEntries(Object.entries(ST_CODE).map(([k, v]) => [v, k]))
const SHOTS = ['bullet', 'arrow', 'orb', 'spit', 'fire']
const DROPS = ['heal', 'ammo', 'gun']
// События боя, которых отклик не показывает: в снимок не идут.
const SKIP = new Set(['strike', 'shotHit', 'shotGone', 'dropGone'])

// ---------- снимок мира (хозяин) ----------

function codes(T) {
  return { kids: Object.keys(T.enemies), wids: T.weapons.map((g) => g.id) }
}
function heroRec(h, wids) {
  const g = h.guns, o = { id: h.n | 0, x: h.x, z: h.z, a: h.aim, hp: Math.ceil(h.hp), mx: h.max }
  if (h.down > 0) o.dn = r2(h.down)
  if (h.inv > 0) o.iv = 1
  if (h.moving) o.mv = 1
  if (h.dashT > 0) o.ds = 1
  if (h.target) o.tg = h.target
  if (h.k !== 1) o.sp = h.k
  if (g && wids.length) {
    o.w = Math.max(0, wids.indexOf(g.cur)); o.gl = g.list.reduce((m, id) => m | (1 << wids.indexOf(id)), 0)
    o.m = g.mag; o.r = g.reserve === Infinity ? -1 : g.reserve
    if (g.reloading >= 0) o.rl = r2(g.reloading)
  }
  return o
}
function foeRec(e, kids) {
  const o = { id: e.id, k: e.boss ? -1 - e.bi : kids.indexOf(e.kind), x: e.x, z: e.z, a: e.face }
  const s = ST_CODE[e.st] || 0
  if (s) o.s = s
  o.h = Math.max(0, Math.ceil(e.hp))
  if (e.boss || e.mini || e.elite) o.m = e.max
  const f = (e.elite ? 1 : 0) | (e.mini ? 2 : 0) | (e.idle ? 4 : 0)
  if (f) o.f = f
  return o
}
// Мир хозяина в снимок. o: { r номер боя, hs место хозяина, ev события, ln строки своего кода }.
export function packWorld(sim, o = {}) {
  const S = sim.S, T = sim.T, { kids, wids } = codes(T)
  const w = { v: 1, r: o.r || 0, hs: o.hs | 0, t: r2(S.t), sc: S.score, k: S.kills, w: S.wave, ws: S.waves }
  if (S.won) w.won = 1
  if (S.lost) w.lo = 1
  if (S.bossN) w.bn = S.bossN
  if (S.zone) w.zn = S.zone
  if (S.open) w.op = 1
  if (S.key) w.ky = 1
  if (S.keyAt) w.ka = [r2(S.keyAt[0]), r2(S.keyAt[1])]
  if (S.pull > 0) w.pu = r2(S.pull)
  w.pl = S.heroes.map((h) => heroRec(h, wids))
  w.en = S.enemies.slice(0, 60).map((e) => foeRec(e, kids))
  w.sh = S.shots.slice(0, 60).map((s) => { const r = { id: s.id, x: s.x, z: s.z, a: Math.atan2(s.vz, s.vx), l: Math.max(0, SHOTS.indexOf(s.look)) }; if (s.boss) r.b = 1; return r })
  w.dr = S.drops.map((p) => { const r = { id: p.id, k: DROPS.indexOf(p.kind), x: p.x, z: p.z, l: Math.min(99, Math.ceil(p.life)) }; if (p.kind === 'gun') r.g = wids.indexOf(p.gun); return r })
  w.ba = S.barrels.reduce((m, b, i) => (b.alive ? m | (1 << i) : m), 0)
  const O = S.obj
  if (O) { w.ob = { x: O.x, z: O.z, h: r2(O.hp) }; if (O.kind === 'cargo') { w.ob.a = O.face || 0; w.ob.pr = r2(O.prog); if (O.moving) w.ob.mv = 1 } }
  const g = sim.goal
  w.gs = g.snap(); w.an = g.anchor().map(r2)
  if (g.save) w.go = g.save()
  if (o.ev && o.ev.length) w.ev = o.ev
  if (o.ln && Object.keys(o.ln).length) w.ln = o.ln
  return w
}

// Снимок в данные sim.restore (новый хозяин): seatId(n) id игрока места n или '' (ушёл).
export function unpackWorld(T, w, seatId) {
  const { kids, wids } = codes(T)
  const heroes = []
  for (const r of w.pl || []) {
    const id = seatId(r.id)
    if (!id) continue
    const have = wids.filter((_, i) => (r.gl | 0) & (1 << i))
    heroes.push({ id, n: r.id | 0, x: r.x, z: r.z, aim: r.a, hp: r.hp, max: r.mx, down: r.dn || 0, inv: r.iv ? 0.5 : 0, k: fin(r.sp) ? r.sp : 1, have, cur: wids[r.w | 0], mag: fin(r.m) ? r.m : -1 })
  }
  const enemies = (w.en || []).map((r) => ({ id: r.id, kind: r.k >= 0 ? kids[r.k] : 'boss', bi: r.k < 0 ? -1 - r.k : -1, x: r.x, z: r.z, hp: r.h, max: r.m, elite: !!(r.f & 1), mini: !!(r.f & 2), idle: !!(r.f & 4) }))
  const drops = (w.dr || []).map((r) => ({ id: r.id, kind: DROPS[r.k] || 'heal', ...(r.k === 2 ? { gun: wids[r.g] } : {}), x: r.x, z: r.z, life: fin(r.l) ? r.l : 10, ...(r.l >= 99 ? { supply: true } : {}) }))
  const barrels = []
  for (let i = 0; i < 16; i++) barrels.push(!!((w.ba | 0) & (1 << i)))
  return {
    seed: 1 + Math.floor(Math.random() * 1e6), t: w.t, score: w.sc, kills: w.k, wave: w.w, waves: w.ws, bossN: w.bn || 0, zone: w.zn || 0, pull: fin(w.pu) ? w.pu : -1,
    won: !!w.won, lost: !!w.lo, open: !!w.op, key: !!w.ky, keyAt: w.ka, heroes, enemies, drops, barrels, goal: w.go || {},
  }
}

// ---------- события боя ----------

// Событие боя в простые данные: враг, подбор, снаряд и герой ссылками, остальное как есть.
export function packEvent(e, id, T) {
  if (!e || SKIP.has(e.type)) return null
  const { kids, wids } = codes(T)
  const o = { id, y: e.type }
  for (const k of Object.keys(e)) {
    const v = e[k]
    if (k === 'type' || v === undefined) continue
    if (k === 'h') { if (v) o.hn = v.n | 0; continue }
    if (k === 'e') {
      if (e.type === 'enemyShot') continue
      // Метка дождя (не враг): точка и радиус. Враг: id (гость берёт его из зеркала), вид и место; у убитого
      // ещё очки, размер и метки элиты и громилы (его в зеркале уже нет).
      if (v.kind === undefined && !v.boss) { o.e = { id: v.id, x: v.x, z: v.z, r: v.r, rn: 1 }; continue }
      const r = { id: v.id, k: v.boss ? -1 - v.bi : kids.indexOf(v.kind), x: v.x, z: v.z }
      if (e.type === 'kill') { r.sc = v.score; r.sz = r2(v.size || 1); const f = (v.elite ? 1 : 0) | (v.mini ? 2 : 0); if (f) r.f = f }
      o.e = r
      continue
    }
    if (k === 'p') { o.p = { k: DROPS.indexOf(v.kind), x: v.x, z: v.z, ...(v.kind === 'gun' ? { g: wids.indexOf(v.gun) } : {}) }; continue }
    if (k === 's') { o.s = { x: v.x, z: v.z, l: Math.max(0, SHOTS.indexOf(v.look)) }; continue }
    if (typeof v === 'boolean') { if (v) o[k] = 1; continue }
    if (typeof v === 'number' || typeof v === 'string' || Array.isArray(v)) o[k] = v
  }
  return o
}
// Событие из снимка в вид, что ждёт отклик: враг из зеркала (метки идут за ним) или его след.
export function unpackEvent(d, mirror, T) {
  const { kids, wids } = codes(T)
  const e = { type: d.y }
  for (const k of Object.keys(d)) {
    if (k === 'id' || k === 'y') continue
    const v = d[k]
    if (k === 'hn') { e.h = mirror.heroBySeat(v) || null; continue }
    if (k === 'e') { e.e = (!v.rn && mirror.foe(v.id)) || ghost(v, kids, T); continue }
    if (k === 'p') { e.p = { kind: DROPS[v.k] || 'heal', x: v.x, z: v.z, ...(v.g >= 0 ? { gun: wids[v.g] } : {}) }; continue }
    if (k === 's') { e.s = { x: v.x, z: v.z, look: SHOTS[v.l] || 'orb', boss: false }; continue }
    e[k] = v
  }
  for (const k of ['quiet', 'melee', 'boss', 'auto', 'moving', 'foes']) if (k in e) e[k] = !!e[k]
  return e
}
function ghost(v, kids, T) {
  if (v.rn) return { id: v.id, x: v.x, z: v.z, r: v.r, hp: 1, st: 'rest' }
  const boss = v.k < 0, bi = boss ? -1 - v.k : -1, kind = boss ? 'boss' : kids[v.k], def = boss ? T.bosses[bi] : T.enemies[kind]
  const role = boss ? 'boss' : def ? def.role : 'melee', size = v.sz || (def && def.size) || 1
  return { id: v.id, kind, bi, boss, role, x: v.x, z: v.z, face: v.a || 0, st: ST_NAME[v.s | 0] || 'move', hp: v.h || 0, max: v.m || v.h || 1, size, score: v.sc || 0, elite: !!(v.f & 1), mini: !!(v.f & 2), idle: !!(v.f & 4), r: 0.5 * size }
}

// ---------- зеркало мира (гость) ----------

// Состояние того же вида, что у боя (S, goal, guns): вид и экран рисуют его как бой хозяина.
export function makeMirror(T, sim) {
  const LAY = sim.layout, B = T.balance, { kids, wids } = codes(T)
  const defs = Object.fromEntries(T.weapons.map((g) => [g.id, { ...g, auto: true }]))
  const heroes = new Map(), foes = new Map(), shots = new Map(), drops = new Map()
  let S = null, gs = {}, an = [LAY.home[0], LAY.home[1], LAY.ring], me = null, gun = { cur: wids[0] || null, mag: 0, reserve: 0, rl: -1, gl: 1 }
  const blank = (n) => ({ id: 'seat' + n, n, x: LAY.start[0], z: LAY.start[1], vx: 0, vz: 0, aim: -Math.PI / 2, hp: T.hero.hp, max: T.hero.hp, inv: 0, dashT: 0, down: 0, moving: false, k: 1, target: 0, held: T.hero.look.weapon })
  function reset(seat) {
    heroes.clear(); foes.clear(); shots.clear(); drops.clear()
    me = blank(seat | 0)
    S = {
      t: 0, wave: 0, waves: 1, won: false, lost: false, why: '', score: 0, kills: 0, hero: me, heroes: [me], enemies: [], shots: [], drops: [],
      barrels: LAY.barrels.map((b, i) => ({ ...b, i, alive: true })), boss: null, mini: null, target: 0, obj: null, open: false, key: false,
      keyAt: LAY.key ? LAY.key.slice() : [0, 0], pull: -1, bossN: 0, zone: 0, clock: 0,
    }
    gs = T.objective.type === 'survive' ? { left: T.objective.time, time: T.objective.time } : T.objective.type === 'escort' ? { prog: 0, moving: false } : T.objective.type === 'exit' ? { key: false, zone: 1, zones: LAY.n || 1, keeper: false, pull: -1 } : { phase: 'wait' }
    an = [LAY.home[0], LAY.home[1], LAY.ring]
  }
  // Свежий снимок fresh двигает своего героя (seat) сразу, без задержки сглаживания; dt: шаг для плавности.
  function apply(w, seat, fresh, dt) {
    S.t = w.t; S.score = w.sc; S.kills = w.k; S.wave = w.w; S.waves = w.ws; S.won = !!w.won; S.lost = !!w.lo
    S.bossN = w.bn || 0; S.zone = w.zn || 0; S.open = !!w.op; S.key = !!w.ky; S.pull = fin(w.pu) ? w.pu : -1
    if (Array.isArray(w.ka)) S.keyAt = w.ka
    const seen = new Set(), mine = fresh && (fresh.pl || []).find((r) => r.id === seat)
    for (const r of w.pl || []) {
      let h = heroes.get(r.id)
      if (!h) { h = r.id === seat && me && !heroes.size ? me : blank(r.id); h.n = r.id; h.id = 'seat' + r.id; heroes.set(r.id, h); h.x = r.x; h.z = r.z }
      seen.add(r.id)
      const q = r.id === seat && mine ? mine : r
      if (q === mine && Math.hypot(q.x - h.x, q.z - h.z) < 3) { const k = Math.min(1, (dt || 0.016) * 18); h.x += (q.x - h.x) * k; h.z += (q.z - h.z) * k } else { h.x = q.x; h.z = q.z }
      h.aim = q.a; h.hp = q.hp; h.max = q.mx || h.max; h.down = q.dn || 0; h.inv = q.iv ? 0.2 : 0; h.moving = !!q.mv; h.dashT = q.ds ? 0.1 : 0; h.k = fin(q.sp) ? q.sp : 1
      h.target = q.tg || 0; h.held = (T.weapons[q.w | 0] || {}).held || T.hero.look.weapon
      if (r.id === seat) gun = { cur: wids[q.w | 0] || null, mag: q.m | 0, reserve: q.r < 0 ? Infinity : q.r | 0, rl: fin(q.rl) ? q.rl : -1, gl: q.gl | 0 }
    }
    for (const n of [...heroes.keys()]) if (!seen.has(n)) heroes.delete(n)
    me = heroes.get(seat) || me
    S.hero = me
    S.heroes = [...heroes.values()].sort((a, b) => a.n - b.n)
    if (!S.heroes.includes(me)) S.heroes.unshift(me)
    S.target = me.target
    // Враги: те же объекты по id (метки угроз и фигуры идут за ними).
    const fs = new Set()
    S.boss = S.mini = null
    S.enemies = (w.en || []).map((r) => {
      let e = foes.get(r.id)
      if (!e) { e = ghost(r, kids, T); foes.set(r.id, e); e.speed = (e.boss ? T.bosses[e.bi].speed : (T.enemies[e.kind] || ROLE_STATS.melee).speed) * B.enemySpeed }
      fs.add(r.id)
      e.x = r.x; e.z = r.z; e.face = r.a || 0; e.lx = Math.cos(e.face); e.lz = Math.sin(e.face)
      e.st = ST_NAME[r.s | 0] || 'move'; e.hp = r.h; e.max = r.m || Math.max(e.max || 0, r.h)
      e.elite = !!(r.f & 1); e.mini = !!(r.f & 2); e.idle = !!(r.f & 4)
      if (!e.sized) { e.sized = true; const st = e.boss ? BOSS_STATS : ROLE_STATS[e.role] || ROLE_STATS.melee, k = e.boss ? T.bosses[e.bi] : T.enemies[e.kind] || {}; e.size = (k.size || 1) * (e.elite ? 1.15 : e.mini ? 1.5 : 1); e.r = st.r * (e.boss ? k.size / BOSS_STATS.size : k.size || 1) * (e.elite ? 1.15 : e.mini ? 1.45 : 1) }
      if (e.boss) S.boss = e
      if (e.mini) S.mini = e
      return e
    })
    for (const id of [...foes.keys()]) if (!fs.has(id)) foes.delete(id)
    S.shots = (w.sh || []).map((r) => { let s = shots.get(r.id); if (!s) { s = { id: r.id }; shots.set(r.id, s) } s.x = r.x; s.z = r.z; s.vx = Math.cos(r.a || 0); s.vz = Math.sin(r.a || 0); s.look = SHOTS[r.l] || 'orb'; s.boss = !!r.b; return s })
    keep(shots, S.shots)
    S.drops = (w.dr || []).map((r) => { let p = drops.get(r.id); if (!p) { p = { id: r.id, kind: DROPS[r.k] || 'heal', ...(r.k === 2 ? { gun: wids[r.g] } : {}) }; drops.set(r.id, p) } p.x = r.x; p.z = r.z; p.life = r.l; return p })
    keep(drops, S.drops)
    S.barrels.forEach((b, i) => { b.alive = !!((w.ba | 0) & (1 << i)) })
    if (w.ob) {
      const O = S.obj || (S.obj = { kind: T.objective.type === 'escort' ? 'cargo' : 'defend', r: T.objective.type === 'escort' ? 1.05 : 1.25, max: T.objective.hp })
      O.x = w.ob.x; O.z = w.ob.z; O.hp = w.ob.h; O.face = w.ob.a || 0; O.moving = !!w.ob.mv; O.prog = w.ob.pr || 0
    } else S.obj = null
    if (w.gs) gs = w.gs
    if (Array.isArray(w.an)) an = w.an
  }
  const keep = (map, list) => { const ids = new Set(list.map((o) => o.id)); for (const id of [...map.keys()]) if (!ids.has(id)) map.delete(id) }
  const guns = {
    get cur() { return gun.cur },
    get def() { return defs[gun.cur] || null },
    get mag() { return gun.mag },
    get reserve() { return gun.reserve },
    get reloading() { return gun.rl },
    get cooldown() { return gun.rl >= 0 ? 1 - gun.rl : 0 },
    get list() { return wids.filter((_, i) => gun.gl & (1 << i)) },
  }
  reset(0)
  return {
    apply, reset, guns,
    goal: { snap: () => gs, anchor: () => an, step() {} },
    get S() { return S },
    heroBySeat: (n) => heroes.get(n | 0) || (me && me.n === (n | 0) ? me : null),
    foe: (id) => foes.get(id) || null,
  }
}

// ---------- сессия ----------

// Ввод своего героя в сообщение хозяину: оси, огонь (1), рывок (2), удар (4), перезарядка (8), автоприцел (16).
export function inputMsg(inp) {
  const f = (inp.fire ? 1 : 0) | (inp.dash ? 2 : 0) | (inp.melee ? 4 : 0) | (inp.reload ? 8 : 0) | (inp.auto ? 16 : 0)
  const m = { x: r2(inp.mx || 0), z: r2(inp.mz || 0), f }
  if (!inp.auto && fin(inp.aimX)) { m.ax = r2(inp.aimX); m.az = r2(inp.aimZ) }
  if (inp.next) m.n = inp.next > 0 ? 1 : -1
  if (inp.slot !== undefined) m.s = inp.slot
  return m
}
const clamp1 = (v) => (fin(v) ? Math.max(-1, Math.min(1, v)) : 0)

// net: Golem.net (или заглушка в тестах); again(): гость просит новый бой, хозяин его начинает (игра решает
// как: закрыть итог или начать сразу); now: часы в мс.
export function makeSession(o) {
  const { T, sim, net } = o
  const now = o.now || (() => (globalThis.performance ? performance.now() : Date.now()))
  const mirror = makeMirror(T, sim)
  const world = net.snapshots({ rate: 30, delay: 100 })
  const ins = {}, awayT = {}
  let online = false, host = true, seat = 0, round = 0, room = '', seq = 1, out = [], pushAt = -1e9, sentAt = -1e9, sent = '', held = 0, heldN = 0, heldS
  let seen = null, seenAt = -1e9, seenKey = '', lastEv = 0, evKey = '', ended = 0, askAt = -1e9, waiting = false, stale = null, lastLn = null
  // Счёт для стенда и проверки: события, что гость проиграл (по видам), и снимки, что хозяин отправил.
  const stats = { got: {}, snaps: 0, bytes: 0 }
  const newRound = () => { let r = round; while (r === round) r = 1 + Math.floor(Math.random() * 2e9); return r }
  const seatId = (n) => { const p = net.players.find((q) => (q.n | 0) === (n | 0)); return p ? p.id : '' }

  // Ввод гостей у хозяина: последнее состояние и нажатия до шага, который их сыграет.
  net.on('tdi', (d, from) => {
    if (!online || !net.isHost || !from || !from.id || !d) return
    const g = ins[from.id] || (ins[from.id] = { mx: 0, mz: 0, fire: false, auto: true, press: 0, next: 0, slot: undefined, t: 0 })
    g.mx = clamp1(d.x); g.mz = clamp1(d.z); g.fire = !!(d.f & 1); g.auto = !!(d.f & 16)
    g.aimX = fin(d.ax) ? d.ax : undefined; g.aimZ = fin(d.az) ? d.az : undefined
    g.press |= (d.f | 0) & 14
    if (d.n) g.next = d.n > 0 ? 1 : -1
    if (d.s === 0 || d.s === 1 || d.s === 2) g.slot = d.s
    g.t = now()
  })
  net.on('tda', (d) => { if (online && net.isHost && o.again) o.again(d && d.r) })

  // Хозяин: герои по игрокам комнаты (без связи дольше AWAY с не в бою), ввод каждого на шаг.
  function members(dt) {
    const ids = new Set()
    for (const p of net.players) { awayT[p.id] = p.away ? (awayT[p.id] || 0) + (dt || 0) : 0; if (!p.away || awayT[p.id] < AWAY) ids.add(p.id) }
    for (const h of sim.S.heroes.slice()) if (h !== sim.S.hero && !ids.has(h.id)) sim.leave(h.id)
    for (const p of net.players) if (p.id !== net.id && ids.has(p.id) && !sim.heroOf(p.id)) sim.join(p.id, p.n | 0)
    const map = {}, t = now()
    for (const h of sim.S.heroes) {
      if (h === sim.S.hero) continue
      const g = ins[h.id]
      if (!g || t - g.t > IN_STALE) { map[h.id] = {}; if (g) { g.press = 0; g.next = 0; g.slot = undefined } continue }
      map[h.id] = { mx: g.mx, mz: g.mz, fire: g.fire, auto: g.auto || g.aimX === undefined, aimX: g.aimX, aimZ: g.aimZ, dash: !!(g.press & 2), melee: !!(g.press & 4), reload: !!(g.press & 8), next: g.next, slot: g.slot }
      g.press = 0; g.next = 0; g.slot = undefined
    }
    sim.feed(map)
  }
  // Стал хозяином: мир по последнему снимку прежнего (если он свежее своего), иначе свой или новый бой.
  function adopt() {
    sim.seat(net.id, seat)
    if (seen && seenAt > pushAt && (!round || seen.r === round)) {
      sim.restore(unpackWorld(T, seen, (n) => ((n | 0) === seat ? net.id : seatId(n))))
      round = seen.r
      seq = Math.max(seq, ...(seen.ev || []).map((e) => e.id + 1))
    } else if (!round || !sim.S.heroes.length) { round = newRound(); sim.reset(1 + Math.floor(Math.random() * 1e6)) }
    out = []; pushAt = -1e9
    return 'adopt'
  }
  function sendInput(inp) {
    const m = inputMsg(inp), t = now()
    held |= m.f & 14; if (m.n) heldN = m.n; if (m.s !== undefined) heldS = m.s
    const press = held || heldN || heldS !== undefined
    const key = m.x + ',' + m.z + ',' + (m.f & 17) + ',' + m.ax + ',' + m.az
    if (!press && !(key !== sent && t - sentAt >= IN_EVERY) && t - sentAt < IN_IDLE) return
    m.f = (m.f & 17) | held
    if (heldN) m.n = heldN
    if (heldS !== undefined) m.s = heldS
    if (net.send('tdi', m, net.hostId)) { held = 0; heldN = 0; heldS = undefined; sentAt = t; sent = key }
  }
  // Гость: мир хозяина в зеркало, новые события боя для отклика.
  function guest(dt, inp) {
    sendInput(inp)
    const fresh = world.latest()
    if (fresh && fresh !== seenKey) { seenKey = fresh; seen = fresh; seenAt = now() }
    // Снимки, что лежали в запасе с тех пор, как я был хозяином, старые: ждём первый от нового.
    if (stale && fresh !== stale) stale = null
    const w = stale ? null : world.get()
    if (!w || (ended && w.r === ended)) { waiting = !stale; askAgain(); return [] }
    waiting = false
    if (w.r !== round) { round = w.r; mirror.reset(seat); lastEv = 0; if (ended && w.r !== ended) ended = 0 }
    mirror.apply(w, seat, fresh && fresh.r === w.r ? fresh : null, dt)
    lastLn = w.ln || null
    const evs = [], key = w.r + ':' + w.hs
    if (key !== evKey) { evKey = key; lastEv = 0 }
    for (const d of w.ev || []) if (d && d.id > lastEv) { lastEv = d.id; evs.push(unpackEvent(d, mirror, T)); stats.got[d.y] = (stats.got[d.y] || 0) + 1 }
    return evs
  }
  function askAgain() {
    if (!ended || now() - askAt < ASK_EVERY) return
    askAt = now()
    net.send('tda', { r: ended }, net.hostId)
  }

  return {
    mirror, world, stats,
    get online() { return online },
    get host() { return !online || host },
    get seat() { return seat },
    get round() { return round },
    get waiting() { return online && !host && waiting },
    // Строки своего кода хозяина (game.hud.line) из последнего снимка.
    get lines() { return lastLn },
    // Источник вида и экрана: бой у хозяина и одному, зеркало у гостя.
    get S() { return online && !host ? mirror.S : sim.S },
    get goal() { return online && !host ? mirror.goal : sim.goal },
    get guns() { return online && !host ? mirror.guns : sim.guns },
    // Начало боя (flow start): on по сети. Хозяин сбрасывает бой сам (игра зовёт sim.reset после start).
    start(on) {
      online = !!(on && net.online)
      const code = online ? String(net.room || '') : ''
      if (code !== room) { room = code; ended = 0; round = 0 }
      seat = online && net.me ? net.me.n | 0 : 0
      sim.seat(online ? net.id : 'solo', seat)
      host = !online || net.isHost
      out = []; pushAt = -1e9; waiting = false
      if (online && host) round = newRound()
      if (online && !host) { mirror.reset(seat); askAt = -1e9; askAgain() }
      return host
    },
    stop() { online = false; host = true; ended = 0; sim.seat('solo', 0) },
    // Каждый шаг до боя. Хозяин: роль, игроки, ввод (вернёт 'adopt', если мир только что взят по снимку).
    // Гость: события хозяина для отклика (список).
    before(dt, inp) {
      if (!online) return null
      const was = host
      host = net.isHost
      if (host && !was) { seat = net.me ? net.me.n | 0 : seat; const r = adopt(); members(dt); return r }
      // Отдал хозяйство: зеркало с моего мира, пока не придёт снимок нового хозяина (фигуры не мигают).
      if (!host && was) { mirror.reset(seat); mirror.apply(packWorld(sim, { r: round, hs: seat }), seat, null, 0); lastEv = 0; evKey = ''; stale = world.latest() }
      if (host) { members(dt); return null }
      return guest(dt, inp)
    },
    // Хозяин после шага: события в снимок (последние 0,35 с), снимок 15 раз в секунду.
    after(evs, ln) {
      if (!online || !host) return null
      const t = now()
      let shotSeen = false
      for (const e of evs || []) {
        if (e.type === 'enemyShot') { if (shotSeen) continue; shotSeen = true }
        const d = packEvent(e, seq, T)
        if (d) { seq++; out.push({ t, d }) }
      }
      while (out.length && t - out[0].t > EV_KEEP) out.shift()
      if (t - pushAt < SNAP_EVERY) return null
      pushAt = t
      const w = packWorld(sim, { r: round, hs: seat, ev: out.map((x) => x.d), ln })
      world.push(w)
      stats.snaps++
      if (stats.snaps % 30 === 1) stats.bytes = JSON.stringify(w).length
      return w
    },
    // Своё (game.add деталями) у хозяина во время боя: гостям событием.
    share(parts, at) { if (online && host) out.push({ t: now(), d: { id: seq++, y: 'add', m: parts, at } }) },
    // Бой показан оконченным (итог); гость по «Играть снова» ждёт новый бой хозяина.
    finished() { if (online) ended = round },
    // Окончен бой и открыт итог: у гостя пришёл новый бой хозяина?
    fresh() { const w = online && !net.isHost ? world.latest() : null; return !!(w && ended && w.r !== ended) },
    respawn: RESPAWN,
  }
}
