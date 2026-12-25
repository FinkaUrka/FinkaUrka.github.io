/*
 * genre-world-extend.js: свой код игры поверх движка «3D-мир из-за спины» (js/extra.js получает game). Всё есть
 * сразу после world({ theme }):
 *
 *   game.on(name, fn) -> off    start pick carry drop deliver talk use locked spotted caught lost hit kill down hurt
 *                               goal (шаг цели) life win lose pause
 *   game.every((dt, s) => {})   каждый шаг игры, s = game.state()
 *   game.state()                { t, goal, goals, goalType, lives, hp, score, alarm, timeLeft, hero { x, z, carry, crouch, hidden },
 *                                 people [{ uid, id, role, x, z, state, sus }], items [{ uid, id, kind, x, z }], collected, delivered, kills }
 *   game.act.say(text) give(itemId, n) item(itemId, x, z) teleport(x, z) lives(n) heal(n) alarm(personId?) calm()
 *            time(sec) nextGoal() win() lose()
 *   game.hud.line(id, text)     своя строка на экране (пусто: убрать)
 */
export function makeExtend(sim, T, io) {
  const subs = new Map(), every = []
  let paused = false
  const on = (name, fn) => {
    if (typeof fn !== 'function') return () => {}
    if (!subs.has(name)) subs.set(name, new Set())
    subs.get(name).add(fn)
    return () => subs.get(name).delete(fn)
  }
  const emit = (name, data) => {
    const s = subs.get(name)
    if (!s) return
    for (const fn of [...s]) { try { fn(data || {}) } catch (e) { console.warn('[world] extra ' + name, e) } }
  }
  const state = () => sim.snapshot()
  const num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0)
  const act = {
    say: (t) => io.say(String(t || '').slice(0, 120)),
    give: (id, n = 1) => sim.act.give(String(id), Math.max(1, Math.min(20, Math.round(num(n) || 1)))),
    item: (id, x, z) => sim.act.item(String(id), num(x), num(z)),
    teleport: (x, z) => sim.act.teleport(num(x), num(z)),
    lives: (n) => sim.act.lives(Math.round(num(n))),
    heal: (n) => sim.act.heal(Math.max(0, num(n))),
    alarm: (who) => sim.act.alarm(who ? String(who) : null),
    calm: () => sim.act.calm(),
    time: (sec) => sim.act.time(num(sec)),
    nextGoal: () => sim.act.nextGoal(),
    win: () => sim.act.win(),
    lose: () => sim.act.lose(),
  }
  const who = (p) => (p ? { uid: p.uid, id: p.id, name: p.def.name, role: p.role, x: p.x, z: p.z } : null)
  const what = (it) => (it ? { uid: it.uid, id: it.id, name: it.def.name, kind: it.def.kind, x: it.x, z: it.z } : null)
  function feed(evs) {
    for (const e of evs) {
      switch (e.type) {
        case 'pick': case 'carry': case 'drop': case 'use': case 'locked': emit(e.type, what(e.it)); break
        case 'deliver': emit('deliver', { ...what(e.it), to: e.to }); break
        case 'talk': emit('talk', { ...who(e.p), line: e.line }); break
        case 'spotted': case 'caught': case 'lost': case 'hit': case 'kill': case 'down': emit(e.type, who(e.p)); break
        case 'hurt': emit('hurt', { ...who(e.p), hp: sim.S.hero.hp }); break
        case 'goal': emit('goal', { i: e.i, type: e.g ? e.g.type : null, next: sim.S.gi < T.goals.length ? T.goals[sim.S.gi].type : null }); break
        case 'life': emit('life', { lives: e.lives, why: e.why }); break
        case 'win': emit('win', { stars: sim.S.stars, score: sim.S.score }); break
        case 'lose': emit('lose', { why: e.why }); break
      }
    }
  }
  function tick(dt) {
    if (paused || dt <= 0 || !every.length) return
    const s = state()
    for (const fn of every) { try { fn(dt, s) } catch (e) { console.warn('[world] extra every', e) } }
  }
  const game = {
    on, every: (fn) => { if (typeof fn === 'function') every.push(fn); return () => { const i = every.indexOf(fn); if (i >= 0) every.splice(i, 1) } },
    state, act, hud: { line: (id, t) => io.line(String(id), t ? String(t) : '') },
  }
  return { game, feed, tick, start: () => emit('start', {}), pause: (p) => { paused = p; emit('pause', { on: p }) } }
}
