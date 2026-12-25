/*
 * genre-fight-session.js: ход игры движка «файтинг» (genre-fight.js) без DOM и Phaser: режим (турнир с боссом,
 * двое, выживание), план соперников со сложностью по лестнице, бои Golem.mech.fighter (mech.js) по кадрам 1/60 с и
 * то, чего у механики нет: бросок, рывок двойным нажатием, оглушение от серии ударов, своя связка бойца с бонусом,
 * броски и рывки ИИ, очки. Тот же код в браузере и в тестах на node (механика из vm).
 *
 *   const s = makeSession(Golem.mech, theme, { seed })
 *   s.begin('ladder', [pick1, pick2])    s.step(maskA, maskB) -> события кадра    s.next()    s.state()
 *
 * Маска ввода как у M.fighter.pack плюс два своих бита: THROW (бросок) и DASH (рывок кнопкой). null за бойца ИИ.
 * События кадра (s.events): общие для своего кода (hit block combo special throw stun dash round ko level win lose
 * select) и для вида (attack shot superflash jump land down clash fight over).
 */
import { fighterSpec, keyOf, kindOf, fxOf, THROW, THROW_MOVE, DASH, STUN } from './genre-fight-moves.js'
import { fill, specialName } from './genre-fight-theme.js'

export const BITS = { throw: 2048, dash: 4096 }
export const ARENA_W = 640
export const GAP = 340
const LEVELS = ['easy', 'normal', 'hard']
// Броски и рывки ИИ (их у механики нет): доля кадров, когда боец вплотную и свободен.
const AIX = { easy: { throw: 0.003, dash: 0.004 }, normal: { throw: 0.008, dash: 0.008 }, hard: { throw: 0.014, dash: 0.012 } }
const RESULT_FRAMES = 150

function rng(seed) {
  let s = (seed >>> 0) || 1
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const r2 = (v) => Math.round(v * 100) / 100

// План режима: соперники по очереди, ИИ и поправки силы растут к концу, босс последним (турнир).
export function planOf(T, game, picks, seed = 1) {
  const R = rng(seed * 7 + 3), n = T.fighters.length, shift = T.difficulty === 'easy' ? -1 : T.difficulty === 'hard' ? 1 : 0
  const others = []
  for (let i = 0; i < n; i++) if (i !== picks[0]) others.push(i)
  for (let i = others.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [others[i], others[j]] = [others[j], others[i]] }
  const A = T.arenas, arena = (k) => k % A.length
  const lvl = (p, extra = 0) => LEVELS[clamp((p < 0.34 ? 0 : p < 0.75 ? 1 : 2) + shift + extra, 0, 2)]
  if (game === 'versus') return [{ foe: picks[1] != null ? picks[1] : others[0], ai: null, hp: 1, power: 1, arena: Math.floor(R() * A.length), boss: false, rounds: T.rules.rounds }]
  if (game === 'survival') {
    const len = T.rules.survival
    return Array.from({ length: len }, (_, k) => { const p = len > 1 ? k / (len - 1) : 1; return { foe: others[k % others.length], ai: lvl(p * 0.8), hp: 0.6 + 0.3 * p, power: 0.85 + 0.15 * p, arena: arena(k), boss: false, rounds: 1 } })
  }
  const len = T.rules.ladder
  const plan = Array.from({ length: len - 1 }, (_, k) => { const p = len > 2 ? k / (len - 2) : 1; return { foe: others[k % others.length], ai: lvl(p * 0.9), hp: 0.85 + 0.2 * p, power: 0.9 + 0.12 * p, arena: arena(k), boss: false, rounds: T.rules.rounds } })
  plan.push({ foe: 'boss', ai: LEVELS[clamp(2 + Math.min(0, shift), 0, 2)], hp: 1, power: 1, arena: A.length - 1, boss: true, rounds: T.rules.rounds })
  return plan
}

export function makeSession(M, T, o = {}) {
  const base = M.fighter.moves
  const R = rng((o.seed || T.seed || 1) * 31 + 5)
  const X = T.texts
  const S = { game: null, phase: 'menu', plan: [], at: 0, picks: [0, 1], score: 0, beaten: 0, tries: 0, won: false, lost: false, frame: 0, rf: 0, carry: null, events: [], fight: null, F: [null, null], ext: [null, null], winner: -1 }
  const push = (type, data) => { const e = Object.assign({ type }, data); S.events.push(e); return e }
  const fighterOf = (k) => (k === 'boss' ? T.boss : T.fighters[k])

  // ---------- бой ----------
  function newExt() { return { stun: 0, calm: 0, dizzied: false, pending: false, cool: 0, tapF: -99, tapB: -99, prevDir: 0, prevBits: 0, seq: [], seqMid: -1, done: false, throws: 0 } }
  function startMatch() {
    const P = S.plan[S.at], A = T.fighters[S.picks[0]], B = fighterOf(P.foe)
    S.F = [A, B]
    const specA = fighterSpec(A, base), specB = fighterSpec(B, base, { hp: P.hp, power: P.power })
    specA.moves.grab = { ...THROW_MOVE, recovery: THROW.whiff }
    specB.moves.grab = { ...THROW_MOVE, recovery: THROW.whiff }
    const ai = [o.ai1 || null, P.ai]
    const f = M.fighter({ fighters: [specA, specB], ai, rounds: P.rounds, time: T.rules.time, width: ARENA_W, gap: GAP, seed: (o.seed || 1) * 97 + S.at * 13 + S.tries, keys: false })
    S.fight = f
    S.ext = [newExt(), newExt()]
    S.phase = 'fight'; S.rf = 0; S.winner = -1
    // Выживание: здоровье и шкала идут из прошлого боя (часть здоровья возвращается).
    if (S.game === 'survival' && S.carry) {
      const me = f.p[0]
      me.hp = Math.min(me.maxHp, Math.round(S.carry.hp + me.maxHp * T.rules.heal)); me.meter = S.carry.meter
    }
    wire(f)
    push('level', { n: S.at + 1, of: S.plan.length, game: S.game, foe: B.name, boss: !!P.boss, arena: P.arena, ai: P.ai || '' })
    return f
  }
  const idx = (x) => (x && typeof x.i === 'number' ? x.i : -1)
  function wire(f) {
    f.on('round', (n) => {
      S.ext.forEach((e) => { e.stun = 0; e.calm = 0; e.dizzied = false; e.pending = false; e.seq = []; e.done = false })
      push('round', { n, wins: [f.p[0].wins, f.p[1].wins], final: f.p[0].wins === f.rounds - 1 && f.p[1].wins === f.rounds - 1 })
    })
    f.on('fight', (n) => push('fight', { n }))
    f.on('attack', (x, a) => {
      push('attack', { by: x.i, move: a.name, kind: a.kind })
      if (a.kind === 'special' || a.kind === 'super') {
        const F = S.F[x.i], sup = a.kind === 'super'
        push('special', { by: x.i, move: sup ? 'super' : kindOf(F, a.name) || a.name, name: sup ? X.superMove : F.moves[0] === kindOf(F, a.name) ? F.special : specialName(kindOf(F, a.name), T.lang), super: sup, fx: fxOf(F, a.name) })
      }
    })
    f.on('super', (x) => push('superflash', { by: x.i }))
    f.on('shot', (x, s) => push('shot', { by: x.i, id: s.id, move: s.move, fx: fxOf(S.F[x.i], s.move) }))
    f.on('jump', (x) => push('jump', { who: x.i }))
    f.on('land', (x) => push('land', { who: x.i, x: r2(x.x) }))
    f.on('down', (x) => push('down', { who: x.i, x: r2(x.x) }))
    f.on('clash', (c) => push('clash', { x: c.x, y: c.y }))
    f.on('hit', (h) => onHit(h))
    f.on('block', (h) => {
      push('block', { by: idx(h.by), to: idx(h.to), move: h.move, kind: h.kind, chip: h.dmg, x: h.x, y: h.y, shot: h.shot })
      if (h.ko) push('hit', { by: idx(h.by), to: idx(h.to), move: h.move, kind: h.kind, dmg: h.dmg, combo: 1, x: h.x, y: h.y, ko: true, chip: true })
    })
    f.on('ko', (loser, winner) => roundEnd(idx(winner), 'ko'))
    f.on('timeup', (winner) => roundEnd(idx(winner), 'time'))
    f.on('over', (w) => matchOver(idx(w)))
  }
  function onHit(h) {
    const a = idx(h.by), d = idx(h.to), A = S.fight.p[a], D = S.fight.p[d], E = S.ext[a], ED = S.ext[d]
    push('hit', { by: a, to: d, move: h.move, kind: h.kind, dmg: h.dmg, combo: h.combo, x: h.x, y: h.y, counter: h.counter, ko: h.ko, shot: h.shot })
    if (a === 0) S.score += h.dmg
    if (h.combo >= 2) push('combo', { by: a, n: h.combo, name: '', bonus: 0 })
    // Оглушение: шкала от урона, полная валит раз за раунд (лежащего: как встанет).
    ED.stun += h.dmg * STUN.per; ED.calm = 0
    if (ED.stun >= 100 && !ED.dizzied && !h.ko) { ED.dizzied = true; ED.stun = 0; if (D.st === 'hit') dizzy(d, STUN.frames); else ED.pending = true }
    // Своя связка бойца: нажатия попаданий подряд в одной серии.
    const key = keyOf(h.move)
    if (h.combo <= 1) { E.seq = []; E.done = false }
    if (A.mid !== E.seqMid && key) { E.seq.push(key); E.seqMid = A.mid }
    const keys = S.F[a].combo.keys
    if (!E.done && E.seq.length === keys.length && E.seq.every((k, j) => k === keys[j])) {
      E.done = true
      const bonus = Math.round(D.maxHp * 0.06 * (S.F[a].power || 1))
      hurt(d, bonus, A.face)
      A.meter = Math.min(100, A.meter + 15)
      if (a === 0) S.score += 500
      push('combo', { by: a, n: keys.length, name: S.F[a].combo.name, bonus, signature: true, x: h.x, y: h.y })
    }
  }
  // Урон мимо механики (бонус связки, свой код): нокаут как у механики, лежит и K.O. в конце кадра.
  function hurt(i, n, dir) {
    const D = S.fight.p[i]
    D.hp = Math.max(0, Math.round(D.hp - n))
    if (D.hp <= 0 && D.st !== 'ko') { D.st = 'ko'; D.move = null; D.guard = null; D.vy = D.y > 0 ? 5 : 6.5; D.vx = (dir || -D.face) * 2.8 }
  }
  function dizzy(i, frames) {
    const D = S.fight.p[i]
    if (D.hp <= 0 || D.st === 'ko') return false
    D.st = 'hit'; D.stun = frames; D.low = false; D.move = null; D.guard = null; D.vx = 0
    push('stun', { who: i, sec: r2(frames / 60) })
    return true
  }
  function roundEnd(w, by) {
    const f = S.fight, loser = w >= 0 ? f.p[1 - w] : null
    const perfect = w >= 0 && f.p[w].hp >= f.p[w].maxHp
    if (w === 0 && S.game !== 'versus') { S.score += 300 + Math.max(0, f.timer) * 10 + (perfect ? 2000 : 0) }
    push('ko', { winner: w, loser: loser ? loser.i : -1, by, perfect, round: f.round, wins: [f.p[0].wins, f.p[1].wins] })
  }
  function matchOver(w) {
    const f = S.fight
    S.winner = w; S.phase = 'result'; S.rf = 0
    push('over', { winner: w })
    if (S.game === 'versus') { S.phase = 'done'; S.won = w === 0; S.lost = w === 1; push('win', { game: S.game, winner: w, score: S.score }); return }
    if (w === 0) {
      S.beaten++
      S.score += S.game === 'survival' ? 1500 : 1000 * (S.at + 1)
      S.carry = { hp: f.p[0].hp, meter: f.p[0].meter }
      if (S.at >= S.plan.length - 1) { S.phase = 'done'; S.won = true; push('win', { game: S.game, beaten: S.beaten, score: S.score }) }
    } else if (S.game === 'survival') { S.phase = 'done'; S.lost = true; push('lose', { game: S.game, beaten: S.beaten, score: S.score, final: true }) }
    else push('lose', { game: S.game, level: S.at + 1, score: S.score, final: false })
  }

  // ---------- ввод сверх механики: бросок, рывок; ИИ бросает и рывком сокращает дистанцию ----------
  const free = (f) => (f.st === 'stand' || f.st === 'crouch') && f.y <= 0
  function startMove(f, n) {
    f.st = 'attack'; f.mid++; f.vx = 0; f.guard = null
    f.move = { n, t: 0, s: THROW_MOVE.startup, a: THROW_MOVE.active, r: n === 'grab' ? THROW.whiff : THROW.recovery, hit: false, blk: false, tk: -1 }
  }
  function canThrow(i) {
    const f = S.fight, A = f.p[i], D = f.p[1 - i], reach = S.F[i].reach || 1
    return f.phase === 'fight' && D.y <= 0 && D.inv <= 0 && (D.st === 'stand' || D.st === 'crouch' || (D.st === 'attack' && D.move && (D.move.t < D.move.s || D.move.t >= D.move.s + D.move.a))) && Math.abs(D.x - A.x) <= THROW.range * reach
  }
  function grab(i) {
    const A = S.fight.p[i]
    if (S.fight.phase !== 'fight' || !free(A)) return false
    startMove(A, 'grab')
    push('attack', { by: i, move: 'grab', kind: 'throw' })
    return true
  }
  // Замах кончился: соперник рядом и на ногах, значит бросок; иначе промах (долгое восстановление).
  function throwHit(i) {
    const f = S.fight, A = f.p[i], D = f.p[1 - i]
    if (!canThrow(i)) return
    A.move.n = 'throw'
    const dmg = Math.round(THROW.dmg * (S.F[i].power || 1) * (S.F[i].type === 'grappler' ? THROW.grappler : 1))
    D.move = null; D.guard = null; D.juggle = 2; D.low = false
    D.hp = Math.max(0, D.hp - dmg)
    D.st = D.hp <= 0 ? 'ko' : 'fall'
    D.x = clamp(A.x - A.face * 44, f.left, f.right); D.y = 24; D.vy = 6.5; D.vx = -A.face * 2.6; D.face = A.face
    f.stop = Math.max(f.stop, 12)
    A.meter = Math.min(100, A.meter + 8); D.meter = Math.min(100, D.meter + 5)
    S.ext[1 - i].stun += dmg * STUN.per
    S.ext[i].throws++
    if (i === 0 && S.game !== 'versus') S.score += dmg + 150
    push('throw', { by: i, to: 1 - i, dmg, x: r2((A.x + D.x) / 2), y: 50, ko: D.hp <= 0 })
    push('hit', { by: i, to: 1 - i, move: 'throw', kind: 'throw', dmg, combo: 1, x: r2(A.x + A.face * 20), y: 60, ko: D.hp <= 0 })
  }
  function dash(i, dir) {
    const f = S.fight, A = f.p[i], E = S.ext[i]
    if (f.phase !== 'fight' || !free(A) || E.cool > 0) return false
    A.pv = A.face * (dir > 0 ? DASH.fwd : DASH.back)
    E.cool = DASH.cool
    push('dash', { who: i, dir })
    return true
  }
  const FB = M.fighter.bits
  function readExtra(i, v) {
    const f = S.fight, A = f.p[i], E = S.ext[i]
    const fwBit = A.face > 0 ? FB.right : FB.left, bkBit = A.face > 0 ? FB.left : FB.right
    const fw = v & fwBit ? 1 : 0, bk = v & bkBit ? 1 : 0
    // Двойное нажатие вперёд или назад за DASH.window кадров: рывок или отскок.
    if (fw && !(E.prevDir & 1)) { if (f.frame - E.tapF <= DASH.window) { dash(i, 1); E.tapF = -99 } else E.tapF = f.frame }
    if (bk && !(E.prevDir & 2)) { if (f.frame - E.tapB <= DASH.window) { dash(i, -1); E.tapB = -99 } else E.tapB = f.frame }
    E.prevDir = fw | (bk << 1)
    const press = v & ~E.prevBits
    E.prevBits = v
    if (press & BITS.dash) dash(i, bk ? -1 : 1)
    if (press & BITS.throw) grab(i)
    return v & 2047
  }
  function aiExtra(i) {
    const f = S.fight, A = f.p[i], L = AIX[A.ai && A.ai.lvl] || AIX.normal
    if (f.phase !== 'fight' || f.stop > 0 || !free(A)) return
    const D = f.p[1 - i], dist = Math.abs(D.x - A.x)
    if (canThrow(i) && dist <= THROW.range * 0.9 && R() < L.throw) grab(i)
    else if (dist > 200 && R() < L.dash) dash(i, 1)
  }

  // ---------- кадр ----------
  S.step = (a, b) => {
    S.events = []
    S.frame++
    const f = S.fight
    if (!f || S.phase === 'menu') return S.events
    if (S.phase === 'result') { S.rf++; f.step(0, 0); return S.events }
    if (S.phase === 'done') { f.step(0, 0); return S.events }
    const m = [a, b].map((v, i) => (f.p[i].ai ? null : readExtra(i, v | 0)))
    if (f.stop <= 0) for (let i = 0; i < 2; i++) if (f.p[i].ai) aiExtra(i)
    f.step(m[0], m[1])
    for (let i = 0; i < 2; i++) {
      const p = f.p[i], E = S.ext[i]
      if (E.cool > 0) E.cool--
      if (p.st === 'attack' && p.move && p.move.n === 'grab' && p.move.t === THROW_MOVE.startup) throwHit(i)
      if (E.pending && p.st === 'stand' && f.phase === 'fight') { E.pending = false; dizzy(i, STUN.frames) }
      if (++E.calm > STUN.calm) E.stun = Math.max(0, E.stun - STUN.decay)
    }
    return S.events
  }

  // ---------- режим ----------
  S.begin = (game, picks) => {
    S.game = game; S.picks = [picks && picks[0] != null ? picks[0] : 0, picks && picks[1] != null ? picks[1] : 1]
    S.plan = planOf(T, game, S.picks, o.seed || T.seed || 1)
    Object.assign(S, { at: 0, score: 0, beaten: 0, tries: 0, won: false, lost: false, carry: null, winner: -1 })
    S.events = []
    push('select', { p1: T.fighters[S.picks[0]].name, p2: game === 'versus' ? T.fighters[S.picks[1]].name : '', game })
    startMatch()
    return S
  }
  // Дальше: после победы следующий соперник, после поражения в турнире тот же ещё раз.
  S.next = () => {
    if (S.phase !== 'result') return false
    S.events = []
    if (S.winner === 0) S.at++; else S.tries++
    startMatch()
    return true
  }
  S.ready = () => S.phase === 'result' && S.rf >= RESULT_FRAMES
  // Сразу к бою i плана (точки проверки): прошлые побеждены, бой с начала.
  S.jump = (i) => {
    if (!S.game) return false
    S.events = []
    S.at = clamp(i | 0, 0, S.plan.length - 1); S.beaten = S.game === 'versus' ? 0 : S.at; S.tries = 0; S.won = S.lost = false
    startMatch()
    return true
  }
  S.menu = () => { S.phase = 'menu'; S.fight = null; S.game = null }

  // ---------- действия своего кода ----------
  S.heal = (i, n) => { const p = S.fight && S.fight.p[i]; if (!p || p.hp <= 0) return false; p.hp = Math.min(p.maxHp, Math.round(p.hp + n)); return p.hp }
  S.damage = (i, n) => { const f = S.fight; if (!f || f.phase !== 'fight') return false; hurt(i, n, -f.p[i].face); push('hit', { by: 1 - i, to: i, move: 'extra', kind: 'extra', dmg: Math.round(n), combo: 1, x: r2(f.p[i].x), y: 60, ko: f.p[i].hp <= 0 }); return f.p[i].hp }
  S.energy = (i, n) => { const p = S.fight && S.fight.p[i]; if (!p) return false; p.meter = clamp(Math.round(p.meter + n), 0, 100); return p.meter }
  S.stun = (i, sec) => (S.fight && S.fight.phase === 'fight' ? dizzy(i, Math.round(clamp(sec, 0.2, 3) * 60)) : false)
  S.time = (sec) => { const f = S.fight; if (!f || !T.rules.time) return false; f.timer = clamp(Math.round(f.timer + sec), 1, 99); return f.timer }
  S.finish = (w) => { const f = S.fight; if (!f || f.phase !== 'fight') return false; hurt(1 - w, f.p[1 - w].hp + 1, f.p[w].face); return true }

  // ---------- снимок ----------
  const one = (i) => {
    const f = S.fight, p = f.p[i], F = S.F[i], E = S.ext[i]
    return { name: F.name, hp: p.hp, maxHp: p.maxHp, energy: Math.floor(p.meter), wins: p.wins, x: r2(p.x / ARENA_W), y: r2(p.y / 100), st: p.st, face: p.face, combo: p.combo, stun: Math.round(E.stun), dizzy: p.st === 'hit' && p.stun > 30, ai: p.ai ? p.ai.lvl : '' }
  }
  S.state = () => {
    const f = S.fight
    const base = { game: S.game || '', mode: S.phase === 'menu' ? 'menu' : S.phase, level: S.at + 1, levels: S.plan.length, score: S.score, beaten: S.beaten, won: S.won, lost: S.lost, done: S.phase === 'done' }
    if (!f) return Object.assign(base, { phase: '', round: 0, timer: 0, p1: null, p2: null, dist: 0, boss: false })
    return Object.assign(base, { phase: f.phase, round: f.round, timer: f.timer, p1: one(0), p2: one(1), dist: r2(Math.abs(f.p[1].x - f.p[0].x)), boss: !!(S.plan[S.at] && S.plan[S.at].boss), arena: S.plan[S.at] ? S.plan[S.at].arena : 0 })
  }
  S.text = (k, v) => fill(X[k], v)
  return S
}
