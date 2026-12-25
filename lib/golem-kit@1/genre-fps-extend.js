/*
 * genre-fps-extend.js: свой код агента (js/extra.js) к движку genre-fps.js: свои события боя, снимок game.state()
 * и действия game.act. Общий порядок и ядро в genre-topdown-hooks.js (как у вида сверху и камеры за спиной).
 * Без DOM и three: в браузере его собирает genre-fps.js, в тестах на node тот же код с ботом.
 *
 *   const x = fpsExtend(T, sim, { say, text })   // say(text): крупная надпись; text(at, s, kind): всплывающий текст
 *   x.relay(e) -> [имя, данные] | null             // событие боя -> событие своего кода
 *   x.state(), x.act
 *
 * События (свои): kill hit headshot hurt reload pickup door boss wave shot; общие: start level win lose pause.
 * Действия: score heal damage spawn give say win lose (общие) и hit drop explode speed armor (свои).
 */
import { pointOf, lineText } from './genre-topdown-hooks.js'

export const FPS_EVENTS = ['kill', 'hit', 'headshot', 'hurt', 'reload', 'pickup', 'door', 'boss', 'wave', 'shot']
export const FPS_ACTS = ['score', 'heal', 'damage', 'spawn', 'give', 'say', 'win', 'lose', 'hit', 'drop', 'explode', 'speed', 'armor']

const fin = (v) => typeof v === 'number' && isFinite(v)
// + 0: без минус-нуля (простые данные своего кода переживают JSON как есть).
const r1 = (v) => Math.round(v * 10) / 10 + 0

export function fpsExtend(T, sim, ui = {}) {
  const lv = sim.level, Wd = sim.world
  const gunOf = (id) => T.weapons.find((g) => g.id === id)
  const foe = (e) => ({ id: e.id, kind: e.boss ? 'boss' : e.kind, name: sim.defOf(e).name, role: e.role, boss: !!e.boss, x: r1(e.x), z: r1(e.z), hp: Math.max(0, Math.round(e.hp)), max: e.max, alert: !!e.alert })
  const warn = (s) => console.warn('[fps] act.' + s)

  // Событие боя -> событие своего кода (простые данные).
  function relay(e) {
    const S = sim.S, H = S.hero
    switch (e.type) {
      case 'kill': return e.quiet ? null : ['kill', { ...foe(e.e), head: !!e.head, score: e.e.score }]
      case 'hit': return ['hit', { ...foe(e.e), dmg: Math.round(e.dmg), head: !!e.head }]
      case 'headshot': return ['headshot', foe(e.e)]
      case 'hurt': return ['hurt', { dmg: Math.round(e.dmg), hp: Math.round(H.hp), armor: Math.round(H.armor) }]
      case 'reload': return ['reload', { gun: (gunOf(e.gun) || {}).type || '', time: r1(e.time) }]
      case 'pickup': return e.p.extra ? null : ['pickup', { kind: e.p.kind, gun: e.p.kind === 'gun' ? (gunOf(e.p.gun) || {}).type || '' : '', x: r1(e.p.x), z: r1(e.p.z) }]
      case 'key': return ['pickup', { kind: 'key', gun: '', x: r1(e.x), z: r1(e.z) }]
      case 'door': return ['door', { x: r1(e.x), z: r1(e.z), locked: !!e.locked }]
      case 'boss': return ['boss', foe(e.e)]
      case 'wave': return ['wave', { n: e.n, of: e.m, boss: !!e.boss }]
      case 'shot': return ['shot', { gun: (gunOf(e.gun) || {}).type || '', x: r1(e.to[0]), y: r1(e.to[1]), z: r1(e.to[2]) }]
      case 'won': return ['win', { score: S.score, time: r1(S.t) }]
      case 'lost': return ['lose', { score: S.score, time: r1(S.t), why: e.why || S.why || '' }]
    }
    return null
  }

  // Снимок для своего кода: только числа, строки и списки.
  function state() {
    const S = sim.S, H = S.hero, g = sim.guns, b = S.boss, O = S.obj
    return {
      hero: { x: r1(H.x), y: r1(H.y), z: r1(H.z), hp: Math.round(H.hp), max: H.max, armor: Math.round(H.armor), yaw: Math.round(H.yaw * 100) / 100, speed: H.k },
      score: S.score, level: 1, time: r1(S.t), won: S.won, lost: S.lost, kills: S.kills, heads: S.heads,
      objective: T.objective.type, key: !!S.key, wave: S.wave, waves: S.waves,
      gun: (gunOf(g.cur) || {}).type || '', ammo: g.mag,
      boss: b ? foe(b) : null,
      enemies: S.enemies.slice(0, 60).map(foe),
      obj: O ? { x: r1(O.x), z: r1(O.z), hp: Math.round(O.hp), max: O.max } : null,
      map: { w: lv.W * 2, d: lv.H * 2 },
    }
  }

  // Точка на полу уровня (не в стене): { x, z } -> [x, z].
  function spot(at) {
    const p = pointOf(at)
    if (!p) return null
    return Wd.near(p.x, p.z)
  }
  const num = (v, d, a, b) => (fin(v) ? Math.max(a, Math.min(b, v)) : d)
  const findGun = (id) => T.weapons.find((g) => g.type === id || g.id === id || g.name === id)

  const act = {
    // Очки: +n (можно минус), итог.
    score(n) { if (!fin(n)) { warn('score(n): a number'); return sim.S.score } sim.S.score = Math.max(0, sim.S.score + Math.round(n)); return sim.S.score },
    // Лечение героя на n (25), итог.
    heal(n = 25) {
      const H = sim.S.hero
      if (!fin(n) || n <= 0 || sim.S.lost) return Math.round(H.hp)
      const was = H.hp
      H.hp = Math.min(H.max, H.hp + n)
      if (H.hp > was && ui.text) ui.text([H.x, H.y + 1.4, H.z - 1], '+' + Math.round(H.hp - was), 'heal')
      return Math.round(H.hp)
    },
    // Урон герою n (10): как от врага, броня берёт свою долю. true: прошёл.
    damage(n = 10) { return fin(n) && n > 0 ? sim.ext.hurt(n) : false },
    // Враг темы id в точке { x, z } (без точки: рядом с героем), сразу встревожен. id нового врага или -1.
    spawn(id, at) {
      if (!Object.prototype.hasOwnProperty.call(T.enemies, id)) { warn('spawn: enemy ids ' + Object.keys(T.enemies).join(' ')); return -1 }
      if (sim.S.won || sim.S.lost) return -1
      const p = at === undefined ? null : spot(at)
      const e = sim.ext.spawn(id, p ? { x: p[0], z: p[1] } : null)
      return e ? e.id : -1
    },
    // Выдать: 'heal', 'ammo', 'armor' или оружие темы (тип, имя или id). true: выдано. В событие pickup не идёт.
    give(id) {
      if (sim.S.won || sim.S.lost) return false
      const H = sim.S.hero, at = { x: H.x, z: H.z }
      if (id === 'heal' || id === 'ammo' || id === 'armor') { sim.ext.take({ id: 0, kind: id, extra: true, ...at }); return true }
      const g = findGun(id)
      if (!g) { warn('give: heal, ammo, armor or a weapon of the theme (' + T.weapons.map((w) => w.type).join(' ') + ')'); return false }
      sim.ext.take({ id: 0, kind: 'gun', gun: g.id, extra: true, ...at })
      return true
    },
    // Крупная надпись на 2 с.
    say(text) { const t = lineText(text, 60); if (t && ui.say) ui.say(t); return !!t },
    win() { return sim.ext.win() },
    lose() { return sim.ext.lose('extra') },
    // Урон врагу id (из событий или state().enemies) на n (50). true: попал.
    hit(id, n = 50) {
      const e = sim.S.enemies.find((o) => o.id === id)
      if (!e || !fin(n) || n <= 0) return false
      sim.ext.damage(e, n)
      return true
    },
    // Подбор на полу: 'heal', 'ammo', 'armor' или оружие темы, в точке { x, z } (без точки: перед героем).
    drop(kind, at) {
      const H = sim.S.hero, p = at === undefined ? spot({ x: H.x - Math.sin(H.yaw) * 2, z: H.z - Math.cos(H.yaw) * 2 }) : spot(at)
      if (!p) { warn('drop: at { x, z }'); return false }
      if (kind === 'heal' || kind === 'ammo' || kind === 'armor') { sim.ext.drop({ kind, x: p[0], z: p[1] }); return true }
      const g = findGun(kind)
      if (!g) { warn('drop: heal, ammo, armor or a weapon of the theme'); return false }
      sim.ext.drop({ kind: 'gun', gun: g.id, x: p[0], z: p[1] })
      return true
    },
    // Взрыв в точке: радиус r (3), урон врагам dmg (80), бочки рядом рвутся; героя не задевает.
    explode(at, r = 3, dmg = 80) {
      const p = pointOf(at)
      if (!p) { warn('explode: at { x, z }'); return false }
      sim.ext.explode(p.x, p.z, num(r, 3, 0.5, 12), num(dmg, 80, 0, 2000))
      return true
    },
    // Скорость героя: множитель k (1) от 0.3 до 2, итог.
    speed(k) { const H = sim.S.hero; if (fin(k)) H.k = Math.max(0.3, Math.min(2, k)); return H.k },
    // Броня: +n (25) до 100, итог.
    armor(n = 25) { const H = sim.S.hero; if (fin(n)) H.armor = Math.max(0, Math.min(100, H.armor + n)); return Math.round(H.armor) },
  }
  return { relay, state, act, events: FPS_EVENTS }
}
