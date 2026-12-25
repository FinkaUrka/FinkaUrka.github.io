/*
 * genre-crowd-extend.js: свой код агента (js/extra.js) к движку «толпа» (genre-crowd.js): свои события, снимок
 * game.state() и действия game.act. Общий порядок и ядро в genre-topdown-hooks.js (makeHooks, makePump,
 * makeAdder, makeLines, extendApi). Без DOM и three: в браузере обвязку собирает genre-crowd.js, в тестах на node
 * тот же код с ботом (tests/golemGenreCrowd.test.mjs).
 *
 *   const w = wireCrowd(sim, crowdExtend(T, sim, { say }), { L, lines })
 *   w.step(dt, inp, feel)   шаг игры: отклик feel(e), события и every своего кода
 *   w.begin()               новый забег: события start и level приходят первым шагом
 *   w.pause(on); w.attach(api)
 *
 * События (свои): gate grow loss clash boss bonus wave place trap kill; общие: start level win lose pause.
 * Действия: score heal damage spawn give say win lose (общие) и units gate speed (свои).
 * Цепочка уровней: level приходит в начале каждого уровня, win в конце последнего, lose при гибели отряда;
 * добавленное своим кодом в забеге уходит со сменой уровня.
 */
import { makeHooks, makePump, makeAdder, makeLines, extendApi, lineText, pointOf } from './genre-topdown-hooks.js'
import { gateOf } from './genre-crowd-theme.js'

export const CROWD_EVENTS = ['gate', 'grow', 'loss', 'clash', 'boss', 'bonus', 'wave', 'place', 'trap', 'kill']
export const CROWD_ACTS = ['score', 'heal', 'damage', 'spawn', 'give', 'say', 'win', 'lose', 'units', 'gate', 'speed']

const fin = (v) => typeof v === 'number' && isFinite(v)
const r1 = (v) => Math.round(v * 10) / 10

export function crowdExtend(T, sim, ui = {}) {
  const warn = (s) => console.warn('[crowd] act.' + s)
  const enemyName = (e) => (T.enemies[e] ? T.enemies[e].name : '')

  // Событие игры -> событие своего кода (простые данные).
  function relay(e) {
    const S = sim.S
    switch (e.type) {
      case 'begin': return ['start', { level: e.level, levels: e.levels, mode: e.mode }]
      case 'levelStart': return ['level', { n: e.n, of: e.of, final: e.final, keep: e.keep }]
      case 'won': return ['win', { score: e.score, kills: e.kills, levels: e.levels }]
      case 'lost': return ['lose', { why: e.why, level: e.level, score: S.score }]
      case 'gate': return ['gate', { op: e.op, v: e.v, before: e.before, after: e.after, x: e.x, pack: !!e.pack }]
      case 'grow': return ['grow', { n: e.n, by: e.by }]
      case 'loss': return ['loss', { n: e.n, by: e.by, x: e.x }]
      case 'clash': return ['clash', { enemy: e.e, name: enemyName(e.e), count: e.count, final: !!e.final }]
      case 'boss': return ['boss', { kind: e.kind, name: e.name, hp: e.hp }]
      case 'bonus': return e.extra ? null : ['bonus', { kind: e.kind, n: e.n || 0 }]
      case 'wave': return ['wave', { n: e.n, of: e.of, last: !!e.last }]
      case 'reinforce': return e.side === 'foe' ? ['wave', { n: 0, of: 0, last: false, reinforce: true, size: e.n }] : null
      case 'place': return e.extra ? null : ['place', { kind: e.kind, x: e.x, d: e.d, cost: e.cost || 0 }]
      case 'trap': return ['trap', { kind: e.kind, n: e.n }]
      case 'kill': return ['kill', { n: e.n, enemy: e.e }]
    }
    return null
  }

  // Снимок для своего кода: только числа, строки и списки. hero: середина своего отряда (z = −d), hp: бойцы.
  function state() {
    const s = sim.snapshot(), S = sim.S
    const out = {
      mode: T.mode, phase: s.phase, score: s.score, level: s.level, levels: s.levels, time: s.t, units: s.count || 0, kills: s.kills, won: s.won, lost: s.lost, keep: s.keep,
      hero: { x: s.x || 0, y: 0, z: -(s.d || 0), hp: s.count || 0 }, boss: s.boss ? { kind: s.boss.kind, hp: s.boss.hp, max: s.boss.max || 0 } : null, enemies: [],
    }
    if (T.mode === 'run' && S.run) {
      Object.assign(out, { d: s.d, len: s.len, progress: s.progress, weapon: s.w, shield: s.shield })
      out.enemies = S.items.filter((it) => it.kind === 'enemies' && it.count > 0 && it.d - S.run.d < 60).slice(0, 20).map((it) => ({ id: it.id, kind: it.e, x: r1(it.x), z: r1(-it.d), count: it.count }))
      const F = S.run.fin
      if (F.kind === 'army' && F.count > 0) out.enemies.push({ id: F.id, kind: F.e, x: r1(F.x || 0), z: r1(-F.d), count: F.count })
    } else if (T.mode === 'defend' && S.def) {
      const D = S.def
      Object.assign(out, { coins: D.coins, wave: s.wave, waves: s.waves, field: s.field, garrison: D.garrison })
      out.hero.z = 0
      out.enemies = D.foes.slice(0, 30).map((f) => ({ id: f.id, kind: f.e, x: f.x, z: r1(-f.d), count: f.n }))
    } else if (S.bat) {
      const A = S.bat
      Object.assign(out, { form: A.form, charge: A.charge, line: A.line })
      out.enemies = A.regs.filter((r) => r.n > 0).map((r) => ({ id: r.id, kind: r.e, x: r.x, z: r1(-r.d), count: r.n }))
    }
    return out
  }

  // Ворота: '+5' 'x2' '-3' '/2', { op, v } или пара [левые, правые].
  const gateSpec = (v) => (typeof v === 'string' ? gateOf(v) : v && typeof v === 'object' && ['+', 'x', '-', '/'].includes(v.op) && fin(v.v) && v.v > 0 ? { op: v.op, v: Math.min(999, Math.round(v.v)) } : null)
  const live = () => sim.S && sim.S.phase === 'play'
  const act = {
    // Очки: +n (можно минус), итог.
    score(n) { if (!fin(n)) { warn('score(n): a number'); return sim.S.score } return sim.ext.score(n) },
    // Свои бойцы: heal(n) +n (в обороне гарнизону), damage(n) −n; итог.
    heal(n = 10) { if (!fin(n) || n <= 0) return sim.ext.units(0); return sim.ext.units(n) },
    damage(n = 5) { if (!fin(n) || n <= 0) return sim.ext.units(0); return sim.ext.units(-n) },
    units(n) { if (!fin(n)) { warn('units(n): a number, + adds, - removes'); return sim.ext.units(0) } return sim.ext.units(n) },
    // Враги вида темы id: spawn(id, n?, at?) (раннер: at { ahead: метров }, оборона и бой: at { x }). true: вышли.
    spawn(id, n, at) {
      if (!Object.prototype.hasOwnProperty.call(T.enemies, id)) { warn('spawn: enemy ids ' + Object.keys(T.enemies).join(' ')); return false }
      if (n && typeof n === 'object') { at = n; n = undefined }
      return sim.ext.spawn(id, fin(n) ? n : 10, at && typeof at === 'object' ? at : undefined)
    },
    // Бонус: cannon shield hero weapon (оборона: cannon coins weapon). true: выдан.
    give(kind) { const ok = sim.ext.give(kind); if (!ok) warn('give: cannon shield hero weapon (defend: cannon coins weapon)'); return ok },
    // Крупная надпись на 2 с.
    say(text) { const t = lineText(text, 60); if (t && ui.say) ui.say(t); return !!t },
    win() { return sim.ext.win() },
    lose() { return sim.ext.lose() },
    // Свои ворота впереди: gate('x2', { ahead: 20, x }) или пара gate(['x2', '-5']). true: стоят.
    gate(spec, at) {
      if (!live()) return false
      const g = Array.isArray(spec) ? spec.slice(0, 2).map(gateSpec) : gateSpec(spec)
      if (!g || (Array.isArray(g) && (g.length < 2 || !g[0] || !g[1]))) { warn("gate: '+5' 'x2' '-3' '/2' or a pair ['x2', '-5']"); return false }
      const p = at && typeof at === 'object' ? { ahead: fin(at.ahead) ? at.ahead : undefined, x: fin(at.x) ? at.x : undefined } : fin(at) ? { ahead: at } : {}
      return sim.ext.gate(g, p)
    },
    // Скорость бега отряда (раннер): множитель k от 0.4 до 2, итог.
    speed(k) { return sim.ext.speed(k) },
  }
  return { relay, state, act, events: CROWD_EVENTS }
}

// Обвязка своего кода из ядра (как wireExtend в genre-topdown-hooks.js) с цепочкой уровней: события start и level
// приходят из игры (begin, levelStart), добавленное в забеге уходит на каждом новом уровне.
export function wireCrowd(sim, x, o = {}) {
  const hooks = makeHooks('crowd', x.events)
  const adder = makeAdder(o.L || null, 'crowd')
  const lines = o.lines || makeLines()
  const pump = makePump(hooks, x.relay, x.state, 'crowd')
  let done = 0, paused = false
  return {
    hooks, adder, lines,
    step(dt, inp, feel) {
      const list = sim.events
      const late = list && list.length > done ? list.slice(done) : null
      const evs = sim.step(dt, inp)
      if (late) evs.unshift(...late)
      if (evs.some((e) => e.type === 'levelStart')) adder.level()
      done = pump(evs, dt, feel)
      return evs
    },
    begin() { done = 0 },
    pause(on) { if (!!on === paused) return; paused = !!on; hooks.emit('pause', { on: paused }) },
    attach: (api) => extendApi(api, { hooks, state: x.state, act: x.act, adder, lines }),
  }
}
export { pointOf }
