/*
 * genre-topdown-extend.js: свой код агента (js/extra.js) к движку genre-topdown.js: свои события боя, снимок
 * game.state() и действия game.act. Общий порядок и ядро в genre-topdown-hooks.js. Без DOM и three: в браузере
 * его собирает genre-topdown.js, в тестах на node тот же код с ботом (tests/golemGenreTopdown.test.mjs).
 *
 *   const x = topdownExtend(T, sim, { say, text })   // say(text): надпись; text(at, s, color): всплывающий текст
 *   x.relay(e) -> [имя, данные] | null                 // событие боя -> событие своего кода
 *   x.state(), x.act
 *
 * События (свои): kill hit hurt wave boss pickup dash shot explode; общие: start level win lose pause.
 * Действия: score heal damage spawn give say win lose (общие) и hit drop explode speed (свои).
 * Сеть (тема с online): свой код считает только хозяин комнаты; hero в снимке и действиях его герой, heroes
 * все герои { n, x, z, hp, max, down }, у hurt место n, heal damage give speed берут место n последним.
 * Город (тема с arena 'city'): ещё события cash wanted mission car, в снимке city { money, stars, lives, inCar,
 * mission, missions, owned (сколько своих бизнесов) }, действия cash(n) и wanted(звёзды). Отдельными списками: основное описание движка для агента
 * у предела длины, город описан своим дополнением (server/utils/golemKitGenreCity.ts).
 */
import { pointOf, lineText } from './genre-topdown-hooks.js'

export const TOPDOWN_EVENTS = ['kill', 'hit', 'hurt', 'wave', 'boss', 'pickup', 'dash', 'shot', 'explode']
export const TOPDOWN_ACTS = ['score', 'heal', 'damage', 'spawn', 'give', 'say', 'win', 'lose', 'hit', 'drop', 'explode', 'speed']
export const CITY_EVENTS = ['cash', 'wanted', 'mission', 'car']
export const CITY_ACTS = ['cash', 'wanted']

const fin = (v) => typeof v === 'number' && isFinite(v)
// + 0: без минус-нуля (простые данные своего кода переживают JSON как есть).
const r1 = (v) => Math.round(v * 10) / 10 + 0

export function topdownExtend(T, sim, ui = {}) {
  const W = sim.layout.w, D = sim.layout.d
  const gunOf = (id) => T.weapons.find((g) => g.id === id)
  const foe = (e) => ({ id: e.id, kind: e.boss ? 'boss' : e.kind, name: sim.defOf(e).name, role: e.role, boss: !!e.boss, elite: !!e.elite, x: r1(e.x), z: r1(e.z), hp: Math.max(0, Math.round(e.hp)), max: e.max })
  const warn = (s) => console.warn('[topdown] act.' + s)
  const net = !!T.online
  // Герой места n (сеть); без места свой.
  const heroAt = (n) => (n === undefined ? sim.S.hero : sim.S.heroes.find((h) => h.n === n) || null)

  // Событие боя -> событие своего кода (простые данные).
  function relay(e) {
    const S = sim.S, H = S.hero
    switch (e.type) {
      case 'kill': return e.quiet ? null : ['kill', { ...foe(e.e), score: e.e.score }]
      case 'hit': return ['hit', { ...foe(e.e), dmg: Math.round(e.dmg), melee: !!e.melee }]
      case 'hurt': return ['hurt', net ? { dmg: Math.round(e.dmg), hp: Math.round((e.h || H).hp), n: (e.h || H).n } : { dmg: Math.round(e.dmg), hp: Math.round(H.hp) }]
      case 'wave': return ['wave', { n: e.n, of: e.m, boss: !!e.boss }]
      case 'zone': return ['wave', { n: e.n, of: e.m, zone: true }]
      case 'boss': return ['boss', { ...foe(e.e), n: e.n, of: e.m }]
      case 'pickup': return e.p.extra ? null : ['pickup', { kind: e.p.kind, gun: e.p.kind === 'gun' ? (gunOf(e.p.gun) || {}).type || '' : '', x: r1(e.p.x), z: r1(e.p.z) }]
      case 'dash': return ['dash', { x: r1(e.x), z: r1(e.z) }]
      case 'shot': return ['shot', { gun: (gunOf(e.gun) || {}).type || '', x: r1(e.x), z: r1(e.z), aim: Math.round(e.aim * 100) / 100 }]
      case 'explode': return ['explode', { x: r1(e.x), z: r1(e.z), r: r1(e.r), by: e.src || '' }]
      case 'won': return ['win', { score: S.score, time: r1(S.t) }]
      // Город: деньги, розыск, задания, посадка в машину.
      case 'cash': return ['cash', { n: e.n, total: e.total, why: e.why || '' }]
      case 'wanted': return ['wanted', { stars: e.n }]
      case 'escaped': return ['wanted', { stars: 0 }]
      case 'mission': return ['mission', { n: e.n, of: e.m, kind: e.kind, name: e.name, phase: 'start' }]
      case 'missionDone': return ['mission', { n: e.n, of: e.m, name: e.name, pay: e.pay, phase: 'done' }]
      case 'missionFail': return ['mission', { n: e.n, name: e.name, phase: 'fail' }]
      case 'enter': return ['car', { on: true, police: !!e.police }]
      case 'exit': return ['car', { on: false }]
      case 'lost': return ['lose', { score: S.score, time: r1(S.t), why: e.why || S.why || '' }]
    }
    return null
  }

  // Снимок для своего кода: только числа, строки и списки.
  function state() {
    const S = sim.S, H = S.hero, g = sim.guns, b = S.boss, O = S.obj
    if (net) return { ...solo(S, H, g, b, O), heroes: S.heroes.map((h) => ({ n: h.n, x: r1(h.x), z: r1(h.z), hp: Math.round(h.hp), max: h.max, down: h.down > 0 })) }
    return solo(S, H, g, b, O)
  }
  function solo(S, H, g, b, O) {
    return {
      hero: { x: r1(H.x), y: 0, z: r1(H.z), hp: Math.round(H.hp), max: H.max, aim: Math.round(H.aim * 100) / 100, speed: H.k },
      score: S.score, level: 1, time: r1(S.t), won: S.won, lost: S.lost, kills: S.kills,
      objective: T.objective.type, wave: S.wave, waves: S.waves,
      gun: T.weapons.length && g.cur ? (gunOf(g.cur) || {}).type || '' : '', ammo: T.weapons.length ? g.mag : 0,
      boss: b ? foe(b) : null,
      enemies: S.enemies.slice(0, 60).map(foe),
      obj: O ? { x: r1(O.x), z: r1(O.z), hp: Math.round(O.hp), max: O.max } : null,
      arena: { w: W, d: D }, ...(S.city ? { city: cityState(S) } : {}),
    }
  }

  function cityState(S) {
    const K = S.city, g = sim.goal.snap()
    return { money: K.money, stars: K.stars, lives: K.lives, inCar: !!K.car, speed: K.car ? r1(Math.abs(K.car.v)) : 0, mission: g.n, missions: g.m, kind: g.kind, owned: K.owned.length }
  }
  // Точка внутри арены и не в стене: { x, z } -> [x, z].
  function spot(at) {
    const p = pointOf(at)
    if (!p) return null
    const x = Math.max(-W + 1, Math.min(W - 1, p.x)), z = Math.max(-D + 1, Math.min(D - 1, p.z))
    return sim.nav.near ? sim.nav.near(x, z) : [x, z]
  }
  const num = (v, d, a, b) => (fin(v) ? Math.max(a, Math.min(b, v)) : d)
  // Ствол темы по типу, имени или id.
  const findGun = (id) => T.weapons.find((g) => g.type === id || g.id === id || g.name === id)

  const act = {
    // Очки: +n (можно минус), итог.
    score(n) { if (!fin(n)) { warn('score(n): a number'); return sim.S.score } sim.S.score = Math.max(0, sim.S.score + Math.round(n)); return sim.S.score },
    // Лечение героя на n (25), итог. seat: герой места (сеть), без него свой.
    heal(n = 25, seat) {
      const H = heroAt(seat)
      if (!H) return 0
      if (!fin(n) || n <= 0 || sim.S.lost || H.down > 0) return Math.round(H.hp)
      const was = H.hp
      H.hp = Math.min(H.max, H.hp + n)
      if (H.hp > was && ui.text) ui.text([H.x, 2, H.z], '+' + Math.round(H.hp - was), 'heal')
      return Math.round(H.hp)
    },
    // Урон герою n (10): как от врага (рывок и неуязвимость после удара спасают). true: прошёл.
    damage(n = 10, seat) { const H = heroAt(seat); return !!H && fin(n) && n > 0 ? sim.ext.hurt(n, H.x, H.z, H) : false },
    // Враг темы id в точке { x, z } (без точки: из ворот). id нового врага или -1.
    spawn(id, at) {
      if (!Object.prototype.hasOwnProperty.call(T.enemies, id)) { warn('spawn: enemy ids ' + Object.keys(T.enemies).join(' ')); return -1 }
      if (sim.S.won || sim.S.lost) return -1
      const e = sim.ext.spawn(id, at === undefined ? null : spot(at))
      return e ? e.id : -1
    },
    // Выдать: 'heal', 'ammo' или ствол темы (тип, имя или id). true: выдано. В событие pickup не идёт.
    give(id, seat) {
      const H = heroAt(seat)
      if (sim.S.won || sim.S.lost || !H) return false
      const at = { x: H.x, z: H.z }
      if (id === 'heal' || id === 'ammo') { sim.ext.take({ id: 0, kind: id, extra: true, ...at }, H); return true }
      const g = findGun(id)
      if (!g) { warn('give: heal, ammo or a weapon of the theme (' + T.weapons.map((w) => w.type).join(' ') + ')'); return false }
      sim.ext.take({ id: 0, kind: 'gun', gun: g.id, extra: true, ...at }, H)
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
      const H = sim.S.hero, dx = e.x - H.x, dz = e.z - H.z, d = Math.hypot(dx, dz) || 1
      sim.ext.damage(e, n, dx / d, dz / d)
      return true
    },
    // Подбор на земле: 'heal', 'ammo' или ствол темы, в точке { x, z } (без точки: рядом с героем).
    drop(kind, at) {
      const H = sim.S.hero, p = at === undefined ? spot({ x: H.x + 2, z: H.z }) : spot(at)
      if (!p) { warn('drop: at { x, z }'); return false }
      if (kind === 'heal' || kind === 'ammo') { sim.ext.drop({ kind, x: p[0], z: p[1] }); return true }
      const g = findGun(kind)
      if (!g) { warn('drop: heal, ammo or a weapon of the theme'); return false }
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
    // Скорость бега героя: множитель k (1) от 0.3 до 3, итог.
    speed(k, seat) { const H = heroAt(seat); if (!H) return 1; if (fin(k)) H.k = Math.max(0.3, Math.min(3, k)); return H.k },
  }
  if (!T.city) return { relay, state, act, events: TOPDOWN_EVENTS }
  // Город: деньги +n (минус: списать), итог; розыск: звёзды 0..5 (0 снимает), итог.
  act.cash = (n) => { if (!fin(n)) { warn('cash(n): a number'); return sim.S.city.money } return sim.city.earn(n, 'extra') }
  act.wanted = (n) => { if (!fin(n)) { warn('wanted(stars): 0-5'); return sim.S.city.stars } if (n <= 0) sim.city.clearWanted(); else sim.city.crime(0, 'extra', Math.min(5, Math.round(n))); return sim.S.city.stars }
  return { relay, state, act, events: TOPDOWN_EVENTS.concat(CITY_EVENTS) }
}
