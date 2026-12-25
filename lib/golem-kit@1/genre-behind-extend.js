/*
 * genre-behind-extend.js: свой код агента (js/extra.js) к движку genre-behind.js (гонка, 3D-платформер и бой на
 * технике: battleExtend внизу файла, события fire hit kill destroyed capture wave pickup): свои
 * события, снимок game.state() и действия game.act. Общий порядок и ядро в genre-topdown-hooks.js. Без DOM и
 * three: в браузере его собирает genre-behind.js, в тестах на node тот же код с ботом.
 *
 *   const x = behindExtend(T, sim, { say, text })   // say(text): надпись; text(at, s, kind): всплывающий текст
 *
 * События (свои): lap checkpoint crash jump pickup overtake stomp hurt fall; общие: start level win lose pause.
 * Что сделал сам свой код (act.give, act.damage, act.kill, act.jump), в события не идёт: обработчик не зовёт
 * сам себя по кругу.
 * Действия: score heal damage spawn give say win lose (общие) и boost jump speed kill (свои).
 * Боевая гонка (тема weapons): ещё события fire { weapon } (игрок пустил оружие) и hit { weapon, by, target }
 * (занос от попадания: by и target это player | rival | chaser | traffic), подбор ящика приходит как pickup
 * { kind: вид оружия }, в снимке weapon, ammo, shield, а game.act.give('rocket' | 'mine' | 'gun' | 'shield')
 * выдаёт оружие игроку. Этих событий нет в BEHIND_EVENTS: тот список обязан целиком стоять в основном описании.
 */
import { pointOf, lineText } from './genre-topdown-hooks.js'
import { FOES } from './genre-behind-theme.js'
import { WEAPONS } from './genre-behind-war-theme.js'

export const BEHIND_EVENTS = ['lap', 'checkpoint', 'crash', 'jump', 'pickup', 'overtake', 'stomp', 'hurt', 'fall']
export const BEHIND_ACTS = ['score', 'heal', 'damage', 'spawn', 'give', 'say', 'win', 'lose', 'boost', 'jump', 'speed', 'kill']
export const WAR_EVENTS = ['fire', 'hit']
const RACE_ITEMS = ['boost', 'coin', 'repair'], PLAT_ITEMS = ['item', 'coin', 'heart']

const fin = (v) => typeof v === 'number' && isFinite(v)
// + 0: без минус нуля (-0.04 округляется в -0, а снимок сравнивают с копией через JSON).
const r1 = (v) => Math.round(v * 10) / 10 + 0
const xyz = (a) => ({ x: r1(a[0]), y: r1(a[1]), z: r1(a[2]) })

export function behindExtend(T, sim, ui = {}) {
  const race = T.mode === 'race', G = T.goal, war = race && !!T.weapons
  const who = (c) => (c ? (c === sim.S.cars[0] ? 'player' : c.role) : '')
  const warn = (s) => { console.warn('[behind] act.' + s); return false }
  const car = () => sim.S.cars[0]
  const at = () => (race ? [car().x, car().y, car().z] : [sim.S.hero.x, sim.S.hero.y, sim.S.hero.z])

  // Событие игры -> событие своего кода (простые данные). Сделанное своим кодом (e.extra) не идёт.
  function relay(e) {
    if (e.extra) return null
    const S = sim.S
    switch (e.type) {
      case 'won': return ['win', { score: S.score, time: r1(S.t), why: e.why || '' }]
      case 'lost': return ['lose', { score: S.score, time: r1(S.t), why: e.why || '' }]
    }
    if (race) {
      const me = e.c === car()
      switch (e.type) {
        case 'lap': return ['lap', { n: e.n, of: e.m, final: !!e.final }]
        case 'gate': return ['checkpoint', { n: e.n, bonus: e.bonus, ...xyz(at()) }]
        case 'wall': return ['crash', { by: 'wall', power: r1(e.hit), ...xyz(at()) }]
        case 'smash': return ['crash', { by: 'obstacle', power: 8, ...xyz(e.at) }]
        case 'bump': return ['crash', { by: (e.by && e.by.role) || 'rival', power: r1(e.hit), ...xyz(at()) }]
        case 'caughtHit': return ['hurt', { hp: e.hp, by: 'chaser' }]
        case 'jump': return me ? ['jump', { ...xyz(at()) }] : null
        case 'pickup': return ['pickup', { kind: e.kind, ...xyz(e.at) }]
        case 'warPickup': return me ? ['pickup', { kind: e.kind, ...xyz(e.at) }] : null
        case 'warFire': return me ? ['fire', { weapon: e.kind }] : null
        case 'warHit': return e.light ? null : ['hit', { weapon: e.kind, by: who(e.by), target: who(e.c), ...xyz(e.at) }]
        case 'place': return e.up ? ['overtake', { place: e.n, of: S.cars.filter((c) => c.role === 'rival').length + 1 }] : null
      }
      return null
    }
    switch (e.type) {
      case 'check': return ['checkpoint', { n: e.n, ...xyz(e.at) }]
      case 'jump': return ['jump', { double: !!e.double, ...xyz(e.at) }]
      case 'bounce': return ['jump', { spring: true, ...xyz(e.at) }]
      case 'item': return ['pickup', { kind: 'item', n: e.n, ...xyz(e.at) }]
      case 'coin': return ['pickup', { kind: 'coin', ...xyz(e.at) }]
      case 'heart': return ['pickup', { kind: 'heart', hp: e.hp, ...xyz(e.at) }]
      case 'stomp': return ['stomp', { i: e.i, kind: e.kind || '', ...xyz(e.at) }]
      case 'hurt': return ['hurt', { hp: S.hp, by: e.why || '' }]
      case 'fall': return ['fall', { hp: e.hp, ...xyz(e.at) }]
    }
    return null
  }

  // Снимок для своего кода: только числа, строки и списки.
  function state() {
    const S = sim.S
    if (race) {
      const c = car(), L = sim.track.L
      return {
        mode: 'race', hero: { x: r1(c.x), y: r1(c.y), z: r1(c.z), hp: G.type === 'escape' ? S.hp : 1, speed: r1(Math.abs(c.speed)) },
        score: S.score, level: 1, time: r1(S.t), won: S.won, lost: S.lost, goal: G.type, phase: S.phase,
        lap: Math.max(1, S.lap || 1), laps: G.laps, place: S.place, racers: S.cars.filter((o) => o.role === 'rival').length + 1,
        progress: Math.round(Math.max(0, Math.min(1, c.p / (G.laps * L))) * 1000) / 1000, nitro: c.nitro, coins: S.coins, timeLeft: r1(S.timeLeft),
        rivals: S.cars.slice(1).map((o) => ({ name: o.name, role: o.role, x: r1(o.x), z: r1(o.z), speed: r1(Math.abs(o.speed)), ahead: o.p > c.p })),
        ...(S.war ? { weapon: c.wp || '', ammo: c.ammo || 0, shield: r1(Math.max(0, c.shield || 0)) } : null),
      }
    }
    const H = S.hero, lv = sim.level
    const foes = S.foes.map((st, i) => [lv.foes[i], st, i]).concat(S.xfoes.map((x, k) => [x.f, x.st, lv.foes.length + k]))
    return {
      mode: 'platform', hero: { x: r1(H.x), y: r1(H.y), z: r1(H.z), hp: S.hp, onGround: !!H.onGround },
      score: S.score, level: 1, time: r1(S.t), won: S.won, lost: S.lost, goal: G.type,
      got: S.got, need: G.count || 0, coins: S.coins, check: S.check, timeLeft: r1(S.timeLeft),
      enemies: foes.filter(([, st]) => st.alive).map(([f, st, i]) => ({ i, kind: f.kind, x: r1(st.x), y: r1(st.y), z: r1(st.z) })),
    }
  }

  const num = (v, d, a, b) => (fin(v) ? Math.max(a, Math.min(b, v)) : d)
  const over = () => sim.S.won || sim.S.lost
  const act = {
    score(n) { if (!fin(n)) { warn('score(n): a number'); return sim.S.score } sim.S.score = Math.max(0, sim.S.score + Math.round(n)); return sim.S.score },
    // Платформер: жизни +n (не больше lives + 2); гонка: у погони жизни +n.
    heal(n = 1) {
      const k = Math.max(1, Math.round(num(n, 1, 1, 9)))
      if (!sim.ext.heal(k)) return false
      if (ui.text) { const a = at(); ui.text([a[0], a[1] + 2, a[2]], '+' + k, 'heal') }
      return true
    },
    // Платформер: минус жизнь (как от врага); гонка: у погони минус n жизней, иначе удар и потеря скорости.
    damage(n = 1) { return over() ? false : sim.ext.damage(Math.max(1, Math.round(num(n, 1, 1, 9)))) },
    // Гонка: бонус boost | coin | repair на трассе у точки { x, z } (без точки: впереди). Платформер: предмет
    // item | coin | heart над платформой у точки или враг walker | hopper | flyer | spiky (или имя врага темы).
    // Номер нового или -1.
    spawn(id, where) {
      const p = where === undefined ? null : pointOf(where)
      if (where !== undefined && !p) { warn('spawn: at { x, z }'); return -1 }
      if (race) {
        if (!RACE_ITEMS.includes(id)) { warn('spawn: ' + RACE_ITEMS.join(' ')); return -1 }
        const it = sim.ext.put(id, p ? p.x : undefined, p ? p.z : undefined)
        return it ? it.id : -1
      }
      if (PLAT_ITEMS.includes(id)) { const it = sim.ext.put(id, p); return it ? it.id : -1 }
      const def = T.foes.findIndex((f) => f.kind === id || f.name === id)
      const kind = FOES.includes(id) ? id : def >= 0 ? T.foes[def].kind : null
      if (!kind) { warn('spawn: ' + PLAT_ITEMS.join(' ') + ' or ' + FOES.join(' ')); return -1 }
      return sim.ext.foe(kind, p, Math.max(0, def))
    },
    // Выдать сразу: гонка boost | coin | repair, платформер item | coin | heart.
    give(id) {
      const list = war ? RACE_ITEMS.concat(WEAPONS) : race ? RACE_ITEMS : PLAT_ITEMS
      if (!list.includes(id)) return warn('give: ' + list.join(' '))
      return sim.ext.give(id)
    },
    say(text) { const t = lineText(text, 60); if (t && ui.say) ui.say(t); return !!t },
    win: () => sim.ext.win(),
    lose: () => sim.ext.lose(),
    // Гонка: ускорение на sec секунд (1.5).
    boost(sec = 1.5) { return race ? sim.ext.boost(num(sec, 1.5, 0.2, 5)) : warn('boost: race only') },
    // Платформер: прыжок вверх силой k (1.4; 1 обычный прыжок), как с батута.
    jump(k = 1.4) { return race ? warn('jump: platform only') : sim.ext.jump(num(k, 1.4, 0.5, 2.5)) },
    // Скорость: множитель k (1); гонка 0.5..1.6, платформер 0.5..2. Итог.
    speed(k) { return fin(k) ? sim.ext.speed(race ? num(k, 1, 0.5, 1.6) : num(k, 1, 0.5, 2)) : warn('speed(k): a number') },
    // Платформер: победить врага номер i (из событий stomp и state().enemies).
    kill(i) { return race ? warn('kill: platform only') : fin(i) ? sim.ext.kill(i) : false },
  }
  return { relay, state, act, events: war ? BEHIND_EVENTS.concat(WAR_EVENTS) : BEHIND_EVENTS }
}

// ---------- бой на технике (mode: 'battle', genre-behind-battle.js) ----------
// События: fire { gun } (выстрел игрока), hit { by, target, dmg, side } (player | ally | enemy; side front | side |
// rear | track | ricochet), kill { by, target, name }, destroyed (подбит игрок), capture { team, p } (захват базы,
// шаг 10 %), wave { n, of }, pickup { kind } (repair | ammo | speed), module { by, target, m } (сломан двигатель, башня
// или орудие), cover { by, prop, x, y, z } (сломано укрытие); общие start level win lose pause.
// Действия: score heal damage give spawn say win lose speed.
export const BATTLE_EVENTS = ['fire', 'hit', 'kill', 'destroyed', 'capture', 'wave', 'pickup', 'respawn', 'taken', 'streak', 'assist', 'module', 'cover']
export const BATTLE_ACTS = ['score', 'heal', 'damage', 'give', 'spawn', 'say', 'win', 'lose', 'speed']
const BATTLE_ITEMS = ['repair', 'ammo', 'speed']

// Командный матч для state(): время, запас сторон, точки (буква и чья: us, them, none).
function matchState(sim) {
  const M = sim.match
  if (!M || !M.on) return {}
  const m = M.snap(), side = (o) => (o === 0 ? 'us' : o === 1 ? 'them' : 'none')
  return { matchTime: m.time === null ? null : r1(m.time), tickets: m.tickets ? { us: m.tickets[0], them: m.tickets[1] } : null, points: M.zones().map((z) => ({ id: z.label || z.id, owner: side(z.owner), p: Math.round(z.progress * 100) / 100 })) }
}

export function battleExtend(T, sim, ui = {}) {
  const warn = (s) => { console.warn('[behind] act.' + s); return false }
  const pl = () => sim.S.units[0]
  const role = (u) => (u ? u.role : '')
  function relay(e) {
    if (e.extra) return null
    const S = sim.S
    switch (e.type) {
      case 'won': return ['win', { score: S.score, time: r1(S.t), why: e.why || '' }]
      case 'lost': return ['lose', { score: S.score, time: r1(S.t), why: e.why || '' }]
      case 'shot': return e.u === pl() ? ['fire', { gun: e.gun }] : null
      case 'hit': return ['hit', { by: role(e.by), target: role(e.u), dmg: e.dmg, side: e.side || '', ...(e.at ? xyz(e.at) : null) }]
      case 'kill': return e.u === pl() ? ['destroyed', { by: role(e.by), ...xyz([e.u.x, e.u.y, e.u.z]) }] : ['kill', { by: role(e.by), target: role(e.u), name: e.u.name || '', ...xyz([e.u.x, e.u.y, e.u.z]) }]
      case 'capture': return ['capture', { team: e.team ? 'them' : 'us', p: e.p }]
      case 'wave': return ['wave', { n: e.n, of: e.of }]
      case 'pickup': return e.u === pl() ? ['pickup', { kind: e.kind, ...xyz(e.at) }] : null
      // Командный матч: вернулся в бой, точка или база взята, серия, помощь игрока.
      case 'respawn': return ['respawn', { who: role(e.u), name: e.u.name || '', ...xyz([e.u.x, e.u.y, e.u.z]) }]
      case 'zone': return e.ev === 'taken' ? ['taken', { point: e.label || e.zone, team: e.team ? 'them' : 'us', base: !!e.base }] : null
      case 'streak': return ['streak', { by: role(e.u), n: e.n }]
      case 'assist': return ['assist', { target: role(e.victim), name: e.victim.name || '' }]
      // Поломка модуля (двигатель, башня, орудие) и сломанное укрытие.
      case 'module': return ['module', { by: role(e.by), target: role(e.u), m: e.m }]
      case 'cover': return ['cover', { by: role(e.by), prop: e.o.prop, ...xyz(e.at) }]
    }
    return null
  }
  const unit = (u) => ({ i: u.id, name: u.name || '', kind: u.kind, x: r1(u.x), z: r1(u.z), hp: u.hp, maxHp: u.maxHp, boss: !!u.boss })
  function state() {
    const S = sim.S, p = pl(), G = T.goal
    return {
      mode: 'battle', goal: G.type, phase: S.phase, score: S.score, level: 1, time: r1(S.t), won: S.won, lost: S.lost,
      hero: { x: r1(p.x), y: r1(p.y), z: r1(p.z), hp: p.hp, maxHp: p.maxHp, speed: r1(Math.abs(p.speed)), reload: r1(p.reload), kind: p.kind, gun: p.gun },
      enemies: S.units.filter((u) => u.alive && u.team === 1).map(unit),
      allies: S.units.filter((u) => u.alive && u.team === 0 && u !== p).map(unit),
      kills: S.kills, wave: S.wave, waves: G.waves || 0, base: Math.round(S.base * 100) / 100, timeLeft: r1(S.timeLeft),
      ...matchState(sim),
    }
  }
  const num = (v, d, a, b) => (fin(v) ? Math.max(a, Math.min(b, v)) : d)
  const act = {
    score(n) { if (!fin(n)) { warn('score(n): a number'); return sim.S.score } sim.S.score = Math.max(0, sim.S.score + Math.round(n)); return sim.S.score },
    // Починить игрока на n единиц брони (без числа: на четверть).
    heal(n) {
      const p = pl(), k = Math.round(num(n, p.maxHp * 0.25, 1, 5000))
      if (!sim.ext.heal(k)) return false
      if (ui.text) ui.text([p.x, p.y + 3, p.z], '+' + k, 'heal')
      return true
    },
    // Урон игроку на n (без числа: 10 % брони); как попадание без стрелка.
    damage(n) { const p = pl(); return sim.ext.damage(Math.round(num(n, p.maxHp * 0.1, 1, 5000))) },
    give(id) { return BATTLE_ITEMS.includes(id) ? sim.ext.give(id) : warn('give: ' + BATTLE_ITEMS.join(' ')) },
    // Новая техника: 'enemy' (вид первого врага темы) или 'ally' у точки { x, z } (без точки: на своей базе). Номер или -1.
    spawn(side, where) {
      if (side !== 'enemy' && side !== 'ally') { warn('spawn: enemy | ally'); return -1 }
      const p = where === undefined ? null : pointOf(where)
      if (where !== undefined && !p) { warn('spawn: at { x, z }'); return -1 }
      return sim.ext.spawn(side, p)
    },
    say(text) { const t = lineText(text, 60); if (t && ui.say) ui.say(t); return !!t },
    win: () => sim.ext.win(),
    lose: () => sim.ext.lose(),
    // Скорость игрока: множитель 0.5..1.6. Итог.
    speed(k) { return fin(k) ? sim.ext.speed(num(k, 1, 0.5, 1.6)) : warn('speed(k): a number') },
  }
  return { relay, state, act, events: BATTLE_EVENTS }
}
