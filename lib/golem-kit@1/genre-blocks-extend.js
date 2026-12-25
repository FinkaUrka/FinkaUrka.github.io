/*
 * genre-blocks-extend.js: свой код агента (js/extra.js) к движку genre-blocks.js: свои события игры, снимок
 * game.state() и действия game.act. Общий порядок и ядро в genre-topdown-hooks.js (как у остальных движков).
 * Без DOM и three: в браузере его собирает genre-blocks.js, в тестах на node тот же код с ботом.
 *
 *   const x = blocksExtend(T, sim, { say })   // say(text): крупная надпись
 *   x.relay(e) -> [имя, данные] | null         // событие игры -> событие своего кода
 *   x.state(), x.act
 *
 * События (свои): break place craft pickup night dawn hurt kill goal relic; общие: start level win lose pause.
 * Действия: score heal damage spawn give say win lose (общие) и set get take time feed tp explode (свои).
 */
import { pointOf, lineText } from './genre-topdown-hooks.js'

export const BLOCKS_EVENTS = ['break', 'place', 'craft', 'pickup', 'night', 'dawn', 'hurt', 'kill', 'goal', 'relic']
export const BLOCKS_ACTS = ['score', 'heal', 'damage', 'spawn', 'give', 'say', 'win', 'lose', 'set', 'get', 'take', 'time', 'feed', 'tp', 'explode']

const fin = (v) => typeof v === 'number' && isFinite(v)
const r1 = (v) => Math.round(v * 10) / 10 + 0

export function blocksExtend(T, sim, ui = {}) {
  const BL = T.reg.blocks, IT = T.reg.items
  const warn = (s) => console.warn('[blocks] act.' + s)
  const known = (k) => typeof k === 'string' && (sim.idOf[k] !== undefined || Object.prototype.hasOwnProperty.call(IT, k))
  // Клетка мира из точки { x, y, z }: целые числа или null.
  const cell = (at) => { const p = pointOf(at); return p && fin(p.y) ? [Math.floor(p.x), Math.floor(p.y), Math.floor(p.z)] : null }

  function relay(e) {
    const S = sim.S
    switch (e.type) {
      case 'break': return e.why === 'hero' ? ['break', { block: e.key, drop: e.drop, x: e.x, y: e.y, z: e.z }] : null
      case 'place': return ['place', { block: e.key, x: e.x, y: e.y, z: e.z }]
      case 'craft': return ['craft', { item: e.key, n: e.n }]
      case 'pickup': return ['pickup', { item: e.key, n: e.n, have: sim.count(e.key) }]
      case 'night': return ['night', { n: e.n }]
      case 'dawn': return ['dawn', { n: e.n, day: e.day }]
      case 'hurt': return ['hurt', { dmg: e.dmg, hp: Math.round(e.hp), why: e.why }]
      case 'kill': return ['kill', { id: e.id, kind: e.kind, role: e.role, name: e.name, x: e.x, y: e.y, z: e.z, why: e.why }]
      case 'goal': return ['goal', { n: e.n, of: e.of, kind: e.kind }]
      case 'relic': return ['relic', { n: e.n, of: e.of, x: e.x, y: e.y, z: e.z }]
      case 'won': return ['win', { score: S.score, time: r1(S.t), day: S.day }]
      case 'lost': return ['lose', { score: S.score, time: r1(S.t), day: S.day, why: e.why || '' }]
    }
    return null
  }

  // Снимок для своего кода: только числа, строки и списки.
  function state() {
    const S = sim.S, H = S.hero, W = sim.world, inv = {}
    for (const s of S.slots) if (s) inv[s.k] = (inv[s.k] || 0) + s.n
    const g = sim.goal.snap()
    return {
      hero: { x: r1(H.x), y: r1(H.y), z: r1(H.z), hp: Math.round(H.hp), max: H.max, food: Math.round(H.food), yaw: Math.round(H.yaw * 100) / 100 },
      score: S.score, level: 1, time: r1(S.t), won: S.won, lost: S.lost, mode: T.mode, day: S.day, nights: S.nights, phase: S.phase,
      held: S.slots[S.hot] ? S.slots[S.hot].k : '', inv, broken: S.stats.broken, placed: S.stats.placed, kills: S.stats.kills,
      goal: { step: g.i + 1, of: g.n, kind: g.type, have: g.have, need: g.need },
      mobs: sim.mobs.near(20).map((m) => ({ id: m.id, kind: m.kind, role: m.role, x: m.x, y: m.y, z: m.z, hp: m.hp })),
      map: { w: W.W, d: W.D, h: W.H, sea: W.sea },
    }
  }

  const act = {
    score(n) { if (!fin(n)) { warn('score(n): a number'); return sim.S.score } sim.S.score = Math.max(0, sim.S.score + Math.round(n)); return sim.S.score },
    // Лечение на n (4), итог.
    heal(n = 4) { const H = sim.S.hero; if (fin(n) && n > 0 && !sim.S.lost) H.hp = Math.min(H.max, H.hp + n); return Math.round(H.hp) },
    // Урон герою n (2). true: прошёл.
    damage(n = 2) { return fin(n) && n > 0 ? sim.hurt(n, undefined, undefined, 'extra') : false },
    // Житель темы id в точке { x, z } (без точки: в 8 блоках перед героем). id нового жителя или -1.
    spawn(id, at) {
      const def = Object.prototype.hasOwnProperty.call(T.mobs, id) ? T.mobs[id] : T.animals.find((a) => a.id === id)
      if (!def) { warn('spawn: mob ids ' + Object.keys(T.mobs).concat(T.animals.map((a) => a.id)).join(' ')); return -1 }
      const H = sim.S.hero, W = sim.world, p = at === undefined ? { x: H.x - Math.sin(H.yaw) * 8, z: H.z - Math.cos(H.yaw) * 8 } : pointOf(at)
      if (!p) { warn('spawn: at { x, z }'); return -1 }
      const x = Math.max(2, Math.min(W.W - 3, Math.floor(p.x))), z = Math.max(2, Math.min(W.D - 3, Math.floor(p.z))), y = W.standNear(x, z, Math.floor(fin(p.y) ? p.y : H.y), 10, 14)
      return y < 0 ? -1 : sim.mobs.add(def, x + 0.5, y, z + 0.5).id
    },
    // Выдать n (1) блоков или предметов. Сколько вошло в рюкзак.
    give(id, n = 1) {
      if (!known(id) || id === 'air') { warn('give: a block or item id'); return 0 }
      const got = sim.give(id, Math.max(1, Math.min(640, Math.round(fin(n) ? n : 1))))
      if (got) sim.goal.got(id, got)
      return got
    },
    say(text) { const t = lineText(text, 60); if (t && ui.say) ui.say(t); return !!t },
    win() { return sim.win() },
    lose() { return sim.lose('extra') },
    // Блок в клетку { x, y, z } ('air' убирает). true: поставлен.
    set(at, block) {
      const c = cell(at), id = block === 'air' || block === '' ? 0 : sim.idOf[block]
      if (!c || id === undefined) { warn('set(at { x, y, z }, block id)'); return false }
      const H = sim.S.hero
      if (id && BL[id].solid && c[0] === Math.floor(H.x) && c[2] === Math.floor(H.z) && c[1] >= Math.floor(H.y) && c[1] <= Math.floor(H.y + 1.7)) return false
      const ok = sim.world.set(c[0], c[1], c[2], id)
      // Живой мир (world.physics): соседи клетки просыпаются (песок сыплется, вода течёт).
      if (ok && sim.phys.on) sim.phys.touch(c[0], c[1], c[2])
      return ok
    },
    // Какой блок в клетке { x, y, z }: его id ('air' пусто).
    get(at) { const c = cell(at); if (!c) { warn('get(at { x, y, z })'); return 'air' } const b = BL[sim.world.get(c[0], c[1], c[2])]; return b ? b.key : 'air' },
    // Забрать n (1) из рюкзака. true: было и забрано.
    take(id, n = 1) { return known(id) && !sim.creative ? sim.take(id, Math.max(1, Math.round(fin(n) ? n : 1))) : false },
    // Время суток: 'day' | 'dusk' | 'night'.
    time(name) { return sim.setTime(name) },
    // Сытость: +n (4) до 20, итог.
    feed(n = 4) { const H = sim.S.hero; if (fin(n)) H.food = Math.max(0, Math.min(20, H.food + n)); return Math.round(H.food) },
    // Перенести героя в точку { x, z } (на землю) или { x, y, z }. true: место свободно.
    tp(at) {
      const p = pointOf(at), W = sim.world, H = sim.S.hero
      if (!p) { warn('tp: at { x, z }'); return false }
      const x = Math.max(1, Math.min(W.W - 2, Math.floor(p.x))), z = Math.max(1, Math.min(W.D - 2, Math.floor(p.z))), y = W.standNear(x, z, Math.floor(fin(p.y) ? p.y : W.H - 8), 4, W.H)
      if (y < 0) return false
      H.x = x + 0.5; H.y = y; H.z = z + 0.5; H.vx = H.vy = H.vz = 0
      return true
    },
    // Взрыв в клетке: радиус r (2.5), мягкие блоки рушатся, жителям урон; героя не задевает. В живом мире
    // (world.physics) воронка с рваным краем, бочонки рядом взрываются следом.
    explode(at, r = 2.5) { const c = cell(at); if (!c) { warn('explode: at { x, y, z }'); return false } sim.mobs.explode(c[0] + 0.5, c[1] + 0.5, c[2] + 0.5, Math.max(1, Math.min(5, fin(r) ? r : 2.5)), 0, null); return true },
  }
  return { relay, state, act, events: BLOCKS_EVENTS }
}
