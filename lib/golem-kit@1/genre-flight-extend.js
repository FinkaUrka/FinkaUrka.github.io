/*
 * genre-flight-extend.js: свой код игры (js/extra.js) для движка полётов genre-flight.js: события, снимок
 * game.state() и действия game.act. Общий порядок и ядро в genre-topdown-hooks.js (wireExtend). Без DOM и three.
 *
 *   const x = flightExtend(T, sim, { say, text })   // say(text): надпись; text(at, s, kind): всплывающий текст
 *
 * События (свои): fire hit kill destroyed lock warn ring target landed crash stall respawn escort;
 * общие: start level win lose pause. Сделанное самим своим кодом (act.damage, act.spawn) в события не идёт.
 * Действия: score heal damage give spawn say win lose (общие) и speed boost (свои).
 */
import { pointOf, lineText } from './genre-topdown-hooks.js'
import { fwdOf, len, yawOf, pitchOf } from './genre-flight-math.js'

export const FLIGHT_EVENTS = ['fire', 'hit', 'kill', 'destroyed', 'lock', 'warn', 'ring', 'target', 'landed', 'crash', 'stall', 'respawn', 'escort']
export const FLIGHT_ACTS = ['score', 'heal', 'damage', 'give', 'spawn', 'say', 'win', 'lose', 'speed', 'boost']
export const FLIGHT_ITEMS = ['missiles', 'flares', 'bombs', 'repair']

const fin = (v) => typeof v === 'number' && isFinite(v)
const r1 = (v) => Math.round(v * 10) / 10 + 0
const xyz = (a) => ({ x: r1(a[0]), y: r1(a[1]), z: r1(a[2]) })

export function flightExtend(T, sim, ui = {}) {
  const warn = (s) => { console.warn('[flight] act.' + s); return false }
  const pl = () => sim.player
  // Кто это для своего кода: player | ally | enemy | ground | escort.
  const role = (u) => (!u ? '' : u === pl() ? 'player' : u.role === 'escort' ? 'escort' : u.type === 'ground' ? 'ground' : u.team === 0 ? 'ally' : 'enemy')
  function relay(e) {
    if (e.extra) return null
    const S = sim.S, me = e.a === pl()
    switch (e.type) {
      case 'won': return ['win', { score: S.score, time: r1(S.t), why: e.why || '' }]
      case 'lost': return ['lose', { score: S.score, time: r1(S.t), why: e.why || '' }]
      case 'fire': return me ? ['fire', { weapon: e.weapon }] : null
      case 'hit': return e.how === 'extra' ? null : ['hit', { by: role(e.by), target: role(e.a), dmg: Math.round(e.dmg * 10) / 10, ...(e.at ? xyz(e.at) : xyz(e.a.pos)) }]
      case 'kill': return me ? ['destroyed', { by: role(e.by), ...xyz(e.at) }] : ['kill', { by: role(e.by), target: role(e.a), name: e.a.name || e.a.sub || '', ...xyz(e.at) }]
      case 'lock': return me ? ['lock', { target: role(e.target) }] : null
      case 'warn': return ['warn', { kind: e.kind }]
      case 'ring': return ['ring', { n: e.n, of: e.of, lap: e.lap }]
      case 'target': return ['target', { n: e.n, of: e.of, sub: e.g.sub }]
      case 'landed': return me ? ['landed', { speed: e.speed }] : null
      case 'crash': return me ? ['crash', { by: e.by }] : null
      case 'stall': return me ? ['stall', {}] : null
      case 'respawn': return me ? ['respawn', { lives: fin(e.lives) ? e.lives : -1 }] : null
      case 'escort': return ['escort', { alive: e.alive, of: e.of, hit: !!e.hit }]
    }
    return null
  }
  const unit = (u) => ({ i: u.id, name: u.name || '', kind: u.kind || u.sub, x: r1(u.pos[0]), y: r1(u.pos[1]), z: r1(u.pos[2]), hp: Math.round(u.hp) })
  function state() {
    const S = sim.S, p = pl(), s = sim.snapshot()
    return {
      mode: 'flight', goal: T.goal.type, phase: S.phase, score: S.score, level: 1, time: r1(S.t), won: S.won, lost: S.lost,
      hero: { x: r1(p.pos[0]), y: r1(p.pos[1]), z: r1(p.pos[2]), speed: Math.round(len(p.vel)), alt: s.hero.alt, hp: Math.round(p.hp), maxHp: p.maxHp, throttle: r1(p.thr), heat: r1(p.heat),
        missiles: p.missiles, bombs: p.bombs, flares: p.flares, kind: p.kind, locked: p.lock.locked, yaw: r1(yawOf(fwdOf(p.q))), pitch: r1(pitchOf(fwdOf(p.q))) },
      enemies: S.air.filter((u) => u.alive && u.team === 1).map(unit),
      allies: S.air.filter((u) => u.alive && u.team === 0 && u !== p && u.role !== 'escort').map(unit),
      ground: S.ground.filter((g) => g.alive && g.role !== 'escort').map((g) => ({ ...unit(g), sub: g.sub })),
      kills: S.kills, rings: { passed: s.rings.passed, total: s.rings.total }, targets: { left: S.targetsLeft, total: S.targetsTotal },
      escort: { alive: s.escort.alive, total: s.escort.total, progress: s.escort.progress }, timeLeft: r1(S.timeLeft), team: s.team,
    }
  }
  const num = (v, d, a, b) => (fin(v) ? Math.max(a, Math.min(b, v)) : d)
  const act = {
    score(n) { if (!fin(n)) { warn('score(n): a number'); return sim.S.score } return sim.ext.score(n) },
    heal(n) {
      const p = pl(), k = Math.round(num(n, p.maxHp * 0.25, 1, 5000))
      if (!sim.ext.heal(k)) return false
      if (ui.text) ui.text(p.pos, '+' + k, 'heal')
      return true
    },
    damage(n) { const p = pl(); return sim.ext.damage(Math.round(num(n, p.maxHp * 0.1, 1, 5000))) },
    give(id) { return FLIGHT_ITEMS.includes(id) ? sim.ext.give(id) : warn('give: ' + FLIGHT_ITEMS.join(' ')) },
    // Новая машина: 'enemy' (вид первого врага темы) или 'ally' у точки { x, z, y? } (без точки: на своей стороне).
    spawn(side, where) {
      if (side !== 'enemy' && side !== 'ally') { warn('spawn: enemy | ally'); return -1 }
      const p = where === undefined ? null : pointOf(where)
      if (where !== undefined && !p) { warn('spawn: at { x, z }'); return -1 }
      return sim.ext.spawn(side, p)
    },
    say(text) { const t = lineText(text, 60); if (t && ui.say) ui.say(t); return !!t },
    win: () => sim.ext.win(),
    lose: () => sim.ext.lose(),
    // Скорость машины игрока: множитель 0.5..1.6.
    speed(k) { return fin(k) ? sim.ext.speed(num(k, 1, 0.5, 1.6)) : warn('speed(k): a number') },
    // Форсаж без нагрева на sec секунд (1..20).
    boost(sec) { return sim.ext.boost(num(sec, 3, 1, 20)) },
  }
  return { relay, state, act, events: FLIGHT_EVENTS }
}
