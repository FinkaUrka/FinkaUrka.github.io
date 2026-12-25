/*
 * genre-td-extend.js: свой код игры поверх движка «защита башнями» (общий порядок движков жанров: js/extra.js
 * получает game). Всё есть сразу после td({ theme }):
 *
 *   game.on(name, fn) -> off      start wave cleared kill leak build upgrade sell boss bossDown early win lose pause
 *   game.every((dt, s) => {})     каждый шаг игры (секунды игры с ускорением), s = game.state()
 *   game.state()                  { wave, waves, gold, lives, kills, score, phase, towers [{ uid, kind, lv, x, y }], enemies [{ uid, id, role, x, y, hp }] }
 *   game.act.gold(n) lives(n) spawn(enemyId, path?) wave() damageAll(n) slowAll(k, sec) build(kind, x, y) upgrade(uid) say(text) win() lose()
 *   game.hud.line(id, text)       своя строка на экране (пусто: убрать)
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
    for (const fn of [...s]) { try { fn(data || {}) } catch (e) { console.warn('[td] extra ' + name, e) } }
  }
  const state = () => {
    const s = sim.snapshot()
    return { wave: s.wave, waves: s.waves, gold: s.gold, lives: s.lives, kills: s.kills, score: s.score, phase: s.phase, speed: s.speed, won: s.won, lost: s.lost, towers: s.towers.map((t) => ({ uid: t.uid, kind: t.kind, lv: t.lv, x: t.x, y: t.y })), enemies: s.enemies.map((e) => ({ uid: e.uid, id: e.id, role: e.role, x: e.x, y: e.y, hp: e.hp })) }
  }
  const act = {
    gold: (n) => sim.act.gold(+n || 0),
    lives: (n) => sim.act.lives(+n || 0),
    spawn: (id, path = 0) => { if (T.enemies.some((e) => e.id === id)) sim.spawn(id, Math.max(0, Math.round(+path || 0))) },
    wave: () => sim.callWave(),
    damageAll: (n) => sim.act.damageAll(Math.max(0, +n || 0)),
    slowAll: (k = 0.5, sec = 3) => sim.act.slowAll(Math.max(0, Math.min(0.8, +k || 0)), Math.max(0, Math.min(20, +sec || 0))),
    build: (kind, x, y) => !!sim.build(kind, Math.round(x), Math.round(y)),
    upgrade: (uid) => sim.upgrade(uid),
    say: (t) => io.say(String(t || '').slice(0, 80)),
    win: () => sim.act.win(),
    lose: () => sim.act.lose(),
  }
  const pick = (e) => ({ uid: e.uid, id: e.id, name: e.def.name, role: e.role, x: e.x, y: e.y })
  // События симуляции -> события своего кода.
  function feed(evs) {
    for (const e of evs) {
      switch (e.type) {
        case 'wave': emit('wave', { n: e.n, boss: e.boss }); break
        case 'cleared': emit('cleared', { n: e.n, gold: e.gold }); break
        case 'kill': emit('kill', { ...pick(e.e), gold: e.gold, tower: e.t ? e.t.kind : null }); break
        case 'leak': emit('leak', { ...pick(e.e), lives: e.lives }); break
        case 'build': emit('build', { uid: e.t.uid, kind: e.t.kind, x: e.t.x, y: e.t.y }); break
        case 'upgrade': emit('upgrade', { uid: e.t.uid, kind: e.t.kind, lv: e.t.lv, x: e.t.x, y: e.t.y }); break
        case 'sell': emit('sell', { kind: e.t.kind, gold: e.gold }); break
        case 'boss': emit('boss', { name: e.e.def.name }); break
        case 'bossDown': emit('bossDown', { name: e.e.def.name }); break
        case 'early': emit('early', { gold: e.gold }); break
        case 'won': emit('win', { stars: e.stars }); break
        case 'lost': emit('lose', {}); break
      }
    }
  }
  function tick(dt) {
    if (paused || dt <= 0 || !every.length) return
    const s = state()
    for (const fn of every) { try { fn(dt, s) } catch (e) { console.warn('[td] extra every', e) } }
  }
  const game = {
    on, every: (fn) => { if (typeof fn === 'function') every.push(fn); return () => { const i = every.indexOf(fn); if (i >= 0) every.splice(i, 1) } },
    state, act, hud: { line: (id, t) => io.line(String(id), t ? String(t) : '') },
  }
  return { game, feed, tick, start: () => emit('start', {}), pause: (p) => { paused = p; emit('pause', { on: p }) } }
}
