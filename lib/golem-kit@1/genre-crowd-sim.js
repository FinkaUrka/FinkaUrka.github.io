/*
 * genre-crowd-sim.js: игра движка «толпа» без DOM и three: цепочка уровней, три режима, события, снимок для бота.
 *
 *   const sim = createSim(T, M, { touch })   // M: Golem.mech (M.gate, M.clash, M.cannon, M.formationRadius, M.balance)
 *   sim.reset(level)                           // забег с уровня level (с нуля); события begin и levelStart
 *   const events = sim.step(dt, inp)           // inp: { steer: -1..1, tx: x цели перетаскивания, gate, cannon, attack, form }
 *   sim.snapshot()                             // простые данные: бот, Golem.test.state, HUD
 *
 * run: отряд бежит по дороге (d растёт), x поперёк. Ворота по центру отряда, препятствия убивают ту долю строя,
 *   что над ними, враги навстречу (размен M.clash с силой power), стрельба по ближнему впереди, финал.
 * defend: пушка у линии (x игрока) шлёт пачки бойцов вперёд через ворота, волны врагов идут к линии; монеты за
 *   убитых на свои ворота и пушки; прорыв бьёт гарнизон линии. Финал: великан, армия или крепость врага.
 * battle: своё войско (строй line wedge square), полки врага по полосам идут к линии; огонь, атака в нужный миг,
 *   подкрепления; финал после полков. hold: продержаться время.
 * Уровень выигран: пауза RUN.BETWEEN с, следующий (levelStart) или конец цепочки (won). Отряд погиб: lost.
 */
import { makeLevel, regionAt, squadDps, shooters, unitDps, RUN, DEF, BAT, clamp, r2 } from './genre-crowd-level.js'

const RANGED = new Set(['musket', 'rifle', 'bow', 'crossbow', 'blaster', 'pistol'])
const FORM = {
  line: { shoot: 1.4, kill: 0.9, loss: 1.1, speed: 1 },
  wedge: { shoot: 0.6, kill: 1.45, loss: 0.6, speed: 1.15 },
  square: { shoot: 0.9, kill: 1, loss: 0.8, speed: 0.75, giant: 0.5 },
}
export const FOCUS = ['danger', 'half', 'boss', 'last']
// Линия в бою не шире 16 бойцов (около 10 м из 14): войску остаётся ход вбок.
export const LINE_COLS = 16
const r1 = (v) => Math.round(v * 10) / 10

export function createSim(T, M, opt = {}) {
  const ev = []
  let S = null, lv = null, bm = null, uid = 1
  const emit = (type, o) => { const e = o ? Object.assign({ type }, o) : { type }; ev.push(e); return e }
  const fr = (n, sp = RUN.SP) => M.formationRadius(Math.max(1, n), sp)
  const enemy = (id) => T.enemies[id] || T.enemies[Object.keys(T.enemies)[0]]

  // ---------- забег и уровни ----------
  function reset(level = 0) {
    ev.length = 0
    S = { i: 0, phase: 'play', score: 0, kills: 0, total: 0, over: false, won: false, lost: false, why: '' }
    emit('begin', { level: level + 1, levels: T.levels, mode: T.mode })
    startLevel(Math.max(0, Math.min(T.levels - 1, level | 0)))
  }
  function startLevel(i) {
    lv = makeLevel(T, i, M)
    bm = M.balance.meter()
    Object.assign(S, { i, phase: 'play', t: 0, wait: 0, won: false, lost: false, why: '', shotT: 0, lossAcc: 0, levelKills: 0 })
    if (T.mode === 'run') initRun()
    else if (T.mode === 'defend') initDefend()
    else initBattle()
    emit('levelStart', { n: i + 1, of: T.levels, final: lv.final ? lv.final.kind : '', keep: lv.keep || 0 })
  }
  function levelWon() {
    if (S.phase !== 'play') return
    const n = ours()
    if (lv.keep && n < lv.keep) return levelLost('few')
    S.phase = 'done'; S.wait = RUN.BETWEEN
    S.score += n * 10 + 50 * (S.i + 1)
    bm.end(true)
    emit('levelWon', { n: S.i + 1, of: T.levels, units: n, last: S.i === T.levels - 1 })
  }
  function levelLost(why) {
    if (S.phase !== 'play') return
    S.phase = 'lost'; S.lost = true; S.over = true; S.why = why || 'units'
    bm.end(false)
    emit('lost', { why: S.why, level: S.i + 1 })
  }
  const ours = () => (T.mode === 'run' ? S.run.n : T.mode === 'defend' ? S.def.garrison : S.bat.n)
  function kill(n, e) { if (n > 0) { S.kills += n; S.levelKills += n; S.score += n; emit('kill', { n, e: e || '' }) } }
  function lose(n, by, x, d) {
    if (!(n > 0)) return 0
    bm.death(n)
    emit('loss', { n, by, x: r1(x || 0), d: r1(d || 0) })
    return n
  }

  function step(dt, inp = {}) {
    ev.length = 0
    if (!S || S.over && S.phase !== 'done') return ev
    if (S.phase === 'done') {
      S.wait -= dt
      if (S.wait <= 0) {
        if (S.i + 1 < T.levels) startLevel(S.i + 1)
        else { S.phase = 'win'; S.won = true; S.over = true; emit('won', { score: S.score, kills: S.kills, levels: T.levels }) }
      }
      return ev
    }
    if (S.phase !== 'play') return ev
    S.t += dt
    if (T.mode === 'run') stepRun(dt, inp)
    else if (T.mode === 'defend') stepDefend(dt, inp)
    else stepBattle(dt, inp)
    bm.update(dt, ours())
    return ev
  }

  // ---------- run ----------
  function initRun() {
    S.run = { x: 0, d: 0, n: lv.start, w: 0, hero: false, shield: 0, cannon: null, k: 1, stop: false, clash: null, lossAcc: 0, fin: { ...lv.final, x: 0, seen: false, dead: false, acc: 0, count: lv.final.count }, trap: new Map() }
    S.items = lv.items.map((it) => ({ ...it, used: false, dead: false, got: false, acc: 0, slam: 0 }))
    bm.boss(S.run.fin)
  }
  // Геометрия отряда: полуширина строя ax по x и полудлина bz по d (круг, а в тесноте эллипс той же площади).
  function shape(R, reg) {
    const r = fr(R.n), avail = Math.max(0.25, (reg.hi - reg.lo) / 2 - 0.12), ax = Math.min(r, avail)
    return { r, ax, bz: r > ax ? r * r / ax : r }
  }
  const sawX = (it, t) => it.amp * Math.sin((t / it.period) * Math.PI * 2 + it.phase)
  const overlap = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0))
  function gateHit(R, op, v, it, side) {
    const before = R.n
    R.n = M.gate(R.n, op, v)
    emit('gate', { op, v, before, after: R.n, side: side || 0, id: it.id, x: r1(R.x), d: r1(R.d) })
    if (R.n > before) emit('grow', { n: R.n - before, by: 'gate' })
    else if (R.n < before) lose(before - R.n, 'gate', R.x, R.d)
  }
  function stepRun(dt, inp) {
    const R = S.run, t = S.t
    let reg = regionAt(lv, R.d, R.x)
    let g = shape(R, reg)
    // Поперёк: перетаскивание к цели или стрелки.
    const sx = 7.5 * dt
    if (typeof inp.tx === 'number' && isFinite(inp.tx)) R.x += clamp(inp.tx - R.x, -sx * 1.4, sx * 1.4)
    else R.x += clamp(+inp.steer || 0, -1, 1) * sx
    reg = regionAt(lv, R.d, R.x); g = shape(R, reg)
    // Центр отряда ходит хотя бы на ±0,6 (большая толпа чуть шире дороги): выбор ворот есть всегда.
    const reach = Math.min(g.ax, Math.max(0.2, (reg.hi - reg.lo) / 2 - 0.6))
    R.x = clamp(R.x, reg.lo + reach, reg.hi - reach)
    R.stop = false
    // Враги впереди: идут навстречу, схватка останавливает отряд.
    const F = R.fin
    for (const it of S.items) if (it.kind === 'enemies' && it.count > 0) { if (!it.scaled && it.d - R.d < 38) catchUp(R, it); foeGroup(R, it, g, dt) }
    if (F.kind === 'army' && F.count > 0) foeGroup(R, F, g, dt)
    // Финал: великан идёт навстречу, у крепости отряд стоит под стрелами.
    if (!F.seen && R.d >= F.d - 32) { F.seen = true; catchUp(R, F); emit('boss', { kind: F.kind, name: F.kind === 'giant' ? T.boss.name : F.kind === 'fortress' ? T.fortress.name : F.kind === 'stand' ? T.texts.hold : enemy(F.e).name, hp: F.max || F.count || 0 }) }
    if (F.kind === 'giant' && F.hp > 0 && R.d >= F.d - 8) {
      R.stop = true
      F.d = Math.max(R.d + g.bz + 1.4, F.d - F.speed * dt)
      if (F.d - R.d < g.bz + 1.8) {
        F.acc += F.kill * dt * (R.shield > 0 ? 0 : 1) * (R.hero ? 0.8 : 1)
        const k = Math.min(R.n, Math.floor(F.acc))
        if (k) { F.acc -= k; R.n -= k; lose(k, 'giant', R.x, R.d); if ((F.stomp = (F.stomp || 0) + 1) % 3 === 1) emit('stomp', { x: 0, d: F.d }) }
      }
    }
    // Рубеж (цель hold): отряд встаёт у конца дороги, натиски выходят по расписанию и бегут на него.
    if (F.kind === 'stand' && !F.dead) {
      if (R.d >= F.d - 2) {
        R.stop = true
        if (F.t === undefined) { F.t = 0; F.next = 0; emit('stand', { waves: F.waves.length }) }
        F.t += dt
        while (F.next < F.waves.length && F.waves[F.next].at <= F.t) {
          const w = F.waves[F.next++], E = enemy(w.e)
          const it = { kind: 'enemies', id: 800 + F.next, d: R.d + 24, x: (F.next % 3 - 1) * 1.2, count: w.n, hp: F.hp, acc: 0, e: E.id, power: E.power, speed: F.speed, wave: F.next, planC: lv.plan.squad, planDps: lv.plan.dps }
          catchUp(R, it); it.scaled = true
          S.items.push(it)
          emit('wave', { n: F.next, of: F.waves.length, last: F.next === F.waves.length })
        }
      }
    }
    if (F.kind === 'fortress' && F.hp > 0) {
      if (R.d >= F.d - 7) R.stop = true
      if (R.d >= F.d - 20) {
        F.acc += F.fire * dt * (R.shield > 0 ? 0 : 1)
        const k = Math.min(R.n, Math.floor(F.acc))
        if (k) { F.acc -= k; R.n -= k; lose(k, 'fire', R.x, R.d); emit('arrows', { n: k }) }
      }
    }
    // Схватку мог закончить и огонь: пустой отряд врагов не держит.
    if (R.clash && R.clash.count <= 0) { emit('clashEnd', { id: R.clash.id || 0 }); R.clash = null }
    if (R.clash) R.stop = true
    const d0 = R.d
    if (!R.stop) R.d += lv.speed * R.k * dt
    const moved = R.d - d0
    reg = regionAt(lv, R.d, R.x); g = shape(R, reg)
    const x0 = R.x - g.ax, x1 = R.x + g.ax
    // Предметы на пути.
    for (const it of S.items) {
      const dd = it.d - R.d
      if (dd > 12 || dd < -14) continue
      switch (it.kind) {
        case 'gate': if (!it.used && R.d >= it.d) { it.used = true; const side = R.x < 0 ? -1 : 1, gg = side < 0 ? it.left : it.right; it.picked = side; gateHit(R, gg.op, gg.v, it, side) } break
        case 'single': if (!it.used && R.d >= it.d) { it.used = true; if (Math.abs(R.x - it.x) <= it.w / 2) { it.picked = 1; gateHit(R, it.g.op, it.g.v, it, it.side) } } break
        case 'moving': if (!it.used && R.d >= it.d) { it.used = true; if (Math.abs(R.x - sawX(it, t)) < 1.5) { it.picked = 1; gateHit(R, it.g.op, it.g.v, it, 0) } } break
        case 'saw': case 'pit': {
          const half = it.kind === 'pit' ? it.len / 2 : 0.7
          if (Math.abs(dd) > g.bz + half || moved <= 0) break
          const a = it.kind === 'saw' ? sawX(it, t) - 0.9 : it.a, b = it.kind === 'saw' ? sawX(it, t) + 0.9 : it.b
          const fx = overlap(x0, x1, a, b) / Math.max(0.2, x1 - x0)
          if (fx > 0) trapLoss(R, it, R.n * fx * (it.kind === 'pit' ? 1 : 0.75) * moved / (2 * g.bz + 2 * half))
          break
        }
        case 'hammer': {
          // Молот: поднят 3/4 периода, бьёт в конце; кто под ним в миг удара, гибнет.
          const ph = ((t / it.period) + it.phase) % 1, prev = it.slam
          it.slam = ph
          if (ph < prev) {
            emit('slam', { id: it.id, d: it.d, a: it.a, b: it.b })
            if (Math.abs(dd) < g.bz + 1.2) { const fx = overlap(x0, x1, it.a, it.b) / Math.max(0.2, x1 - x0); if (fx > 0) trapLoss(R, it, R.n * fx * 0.8) }
          }
          break
        }
        case 'wall':
          if (!it.dead && dd < g.bz * 0.4 + 0.4 && dd > -g.bz && overlap(x0, x1, it.a, it.b) > 0.15) {
            it.dead = true
            const k = Math.min(R.n, Math.max(1, Math.ceil(R.n * 0.3 * it.hp / it.max)))
            R.n -= k; emit('trap', { kind: 'wall', n: k, id: it.id }); lose(k, 'wall', R.x, R.d); emit('break', { id: it.id, crash: true })
          }
          break
        case 'crate':
          if (Math.abs(dd) < 0.7 && overlap(x0, x1, it.x - it.w / 2, it.x + it.w / 2) > 0.1) {
            if (!it.dead) {
              const k = Math.min(R.n, Math.max(1, Math.ceil(R.n * 0.3 * it.hp / it.max)))
              it.dead = true; it.got = true; R.n -= k; emit('trap', { kind: 'crate', n: k, id: it.id }); lose(k, 'crate', R.x, R.d); emit('break', { id: it.id, crash: true })
            } else if (!it.got) {
              it.got = true
              if (it.drop.kind === 'weapon') { R.w = Math.min(M.weapons.length - 1, R.w + 1); emit('bonus', { kind: 'weapon', id: it.id, w: R.w }) }
              else { R.n += it.drop.n; emit('bonus', { kind: 'crate', id: it.id, n: it.drop.n }); emit('grow', { n: it.drop.n, by: 'crate' }) }
            }
          }
          break
        case 'cannon': case 'shield': case 'hero':
          if (!it.got && Math.abs(dd) < 0.8 && Math.abs(R.x - it.x) < g.ax + 0.9) {
            it.got = true
            if (it.kind === 'cannon') R.cannon = { left: it.n, gun: M.cannon({ rate: it.n / 6, mult: 1 }) }
            if (it.kind === 'shield') R.shield = 6
            if (it.kind === 'hero') R.hero = true
            emit('bonus', { kind: it.kind, id: it.id, n: it.n || 0 })
          }
          break
      }
    }
    // Пушка-бонус: бойцы прибывают, пока не кончится её запас.
    if (R.cannon) {
      const k = Math.min(R.cannon.left, R.cannon.gun.update(dt))
      if (k > 0) { R.cannon.left -= k; R.n += k; emit('grow', { n: k, by: 'cannon' }); emit('cannonShot', { n: k }) }
      if (R.cannon.left <= 0) R.cannon = null
    }
    if (R.shield > 0) R.shield = Math.max(0, R.shield - dt)
    shootRun(R, g, dt)
    if (R.n <= 0) { R.n = 0; return levelLost(F.kind === 'giant' && F.d - R.d < 12 ? 'giant' : 'units') }
    const finDone = F.kind === 'army' ? F.count <= 0 : F.kind === 'stand' ? F.next >= F.waves.length && !S.items.some((x) => x.wave && x.count > 0) : F.hp <= 0
    if (finDone && !F.dead) { F.dead = true; bm.kill(F, 0); emit('finalDown', { kind: F.kind }); levelWon() }
  }
  // Догоняющая подстройка: отряд отстал от плана (ошибки, пропуски), и враг, только что показавшийся впереди, и
  // финал слабеют до его силы (+10 %). Отряд впереди плана врага не растит: хорошая игра оставляет больше бойцов.
  function catchUp(R, it) {
    it.scaled = true
    const planC = it === R.fin ? lv.plan.squad : it.planC
    if (!planC || it.extra) return
    const dpsPlan = it === R.fin ? lv.plan.dps : it.planDps
    const k = Math.min(1, R.n * 1.1 / planC), kd = dpsPlan ? Math.min(1, squadDps(M, R.n, R.w, R.hero) * 1.1 / dpsPlan) : k
    if (k >= 1 && kd >= 1) return
    if (it.kind === 'enemies' || it.kind === 'army') { it.count = Math.max(1, Math.round(it.count * k)); it.hp = Math.max(0.3, it.hp * kd) }
    if (it.kind === 'giant') { it.hp = it.max = Math.max(5, Math.round(it.hp * kd)); it.kill *= k }
    if (it.kind === 'fortress') { it.hp = it.max = Math.max(5, Math.round(it.hp * kd)); it.fire *= k }
    if (it.kind === 'stand') return
    emit('scaled', { id: it.id || 0, k: r2(k) })
  }
  function trapLoss(R, it, v) {
    if (R.shield > 0 || !(v > 0)) return
    const acc = (R.trap.get(it.id) || 0) + v, k = Math.min(R.n, Math.floor(acc))
    R.trap.set(it.id, acc - k)
    if (k > 0) {
      R.n -= k
      if (!it.hit) { it.hit = true; emit('trap', { kind: it.kind, n: k, id: it.id }) }
      lose(k, it.kind, R.x, R.d)
    }
  }
  // Отряд врагов (и армия финала): навстречу с 30 м, вбок к отряду в своей полосе, схватка при касании.
  function foeGroup(R, it, g, dt) {
    const dd = it.d - R.d, gr = Math.min(fr(it.count, 0.5), 2.6)
    const trigger = it === R.fin ? 24 : 30
    if (dd < trigger) {
      const reg = it.region || [-lv.hw + Math.min(gr, lv.hw - 0.3), lv.hw - Math.min(gr, lv.hw - 0.3)]
      it.x += clamp(clamp(R.x, reg[0], reg[1]) - it.x, -2.5 * dt, 2.5 * dt)
    }
    const touch = g.bz + gr + 0.4
    const lat = Math.abs(it.x - R.x) < g.ax + gr + (R.clash === it ? 1 : 0.3)
    // Схватка держится, пока враги живы и рядом (строй сжимается: касание не мигает).
    if ((dd <= touch || R.clash === it && dd <= touch + 1.5) && lat) {
      it.d = R.d + touch
      if (R.clash !== it) { R.clash = it; emit('clash', { e: it.e, count: it.count, id: it.id || 0, final: it === R.fin }) }
      const p = it.power || 1
      const [, b] = M.clash(Math.ceil(R.n / p), it.count, dt, 25 + 0.5 * Math.min(R.n / p, it.count))
      const k = it.count - b
      it.count = b
      kill(k, it.e)
      bm.hit(it); if (it === R.fin) bm.kill(it, it.count)
      R.lossAcc += k * p * (R.hero ? 0.75 : 1) * (R.shield > 0 ? 0.5 : 1)
      const l = Math.min(R.n, Math.floor(R.lossAcc))
      if (l) { R.lossAcc -= l; R.n -= l; lose(l, 'clash', R.x, R.d) }
      if (it.count <= 0) { R.clash = null; emit('clashEnd', { id: it.id || 0 }) }
    } else {
      if (R.clash === it) R.clash = null
      if (dd < trigger) it.d -= it.speed * dt
    }
  }
  // Стрельба: ближнее живое впереди в пределах RANGE и в досягаемости поперёк.
  function shootRun(R, g, dt) {
    const F = R.fin
    // В рукопашной не стреляют: схватка решает размен.
    if (R.clash) return
    let best = null, bd = Infinity
    const x0 = R.x - g.ax - 0.4, x1 = R.x + g.ax + 0.4
    for (const it of S.items) {
      const dd = it.d - R.d
      if (dd < -0.5 || dd > RUN.RANGE || dd >= bd) continue
      if (it.kind === 'enemies' && it.count > 0 && Math.abs(it.x - R.x) < g.ax + 3) { best = it; bd = dd }
      else if (it.kind === 'crate' && !it.dead && overlap(x0, x1, it.x - it.w / 2, it.x + it.w / 2) > 0) { best = it; bd = dd }
      else if (it.kind === 'wall' && !it.dead && overlap(x0, x1, it.a, it.b) > 0.2) { best = it; bd = dd }
    }
    const fd = F.d - R.d
    if (!F.dead && F.kind !== 'stand' && fd < bd && fd <= RUN.RANGE + (F.kind === 'fortress' ? 4 : 0) && (F.kind === 'army' ? F.count > 0 : F.hp > 0)) { best = F; bd = fd }
    if (!best) return
    const v = squadDps(M, R.n, R.w, R.hero) * dt
    bm.hit(best)
    if (best.kind === 'enemies' || best.kind === 'army') {
      best.acc += v
      let k = 0
      while (best.acc >= best.hp && best.count > 0) { best.acc -= best.hp; best.count--; k++ }
      if (k) { kill(k, best.e); if (best === F) bm.kill(F, F.count) }
    } else if (best.kind === 'crate' || best.kind === 'wall') {
      best.hp = Math.max(0, best.hp - v)
      if (best.hp <= 0 && !best.dead) { best.dead = true; emit('break', { id: best.id, crash: false }) }
    } else best.hp = Math.max(0, best.hp - v)
    S.shotT -= dt
    if (S.shotT <= 0) {
      S.shotT = 1 / Math.min(10, M.weapons[R.w].rate * Math.min(3, Math.max(1, R.n)))
      emit('shot', { kind: best.kind, id: best.id || 0, x: r1(best.x || 0), d: r1(best.d), w: R.w })
    }
  }

  // ---------- defend ----------
  // Три полосы (DEF.LANES): пушка игрока у линии шлёт пачки в полосу под собой, свои пушки в своих полосах,
  // ворота стоят в полосах; враги идут пачками по полосам. Встреча в одной полосе: размен M.clash.
  const LN = DEF.LANES
  const laneOf = (x) => { let b = 0; for (let i = 1; i < LN.length; i++) if (Math.abs(x - LN[i]) < Math.abs(x - LN[b])) b = i; return b }
  function initDefend() {
    S.def = {
      cx: 0, garrison: lv.garrison, max: lv.garrison, coins: 0, gun: M.cannon({ rate: lv.rate, mult: 1 }), pend: 0, packT: 0,
      gates: lv.gates.map((g, j) => ({ ...g, x: LN[g.lane], id: j + 1, own: false })), placed: 0, cannons: [], costs: { ...lv.costs },
      ours: [], foes: [], wave: 0, waveT: 0, waveOn: false, gapT: 2.5, spawned: 0, giant: null, fort: null, finalOn: false, archer: 0, loop: 0,
    }
    const D = S.def, F = lv.final
    if (F && F.kind === 'fortress') { D.fort = { hp: F.hp, max: F.hp, d: DEF.LEN }; bm.boss(D.fort) }
  }
  function placeGate(D) {
    const cost = D.costs.gate, lane = laneOf(D.cx)
    if (D.placed >= lv.maxGates) { emit('nocoins', { kind: 'gate', max: true }); return false }
    if (D.coins < cost) { emit('nocoins', { kind: 'gate', cost }); return false }
    for (const d of [7, 16.5, 25.5, 34]) {
      if (D.gates.some((g) => g.lane === lane && Math.abs(g.d - d) < 4)) continue
      const g = D.placed % 2 === 0 && T.gates.includes('x') ? { op: 'x', v: 2 } : { op: '+', v: 2 + Math.floor(S.i / 3) }
      const gate = { lane, x: LN[lane], d, g, id: 100 + D.placed, own: true }
      D.gates.push(gate); D.placed++; D.coins -= cost; D.costs.gate = Math.round(cost * lv.growK)
      emit('place', { kind: 'gate', x: gate.x, lane, d, cost, op: g.op, v: g.v, id: gate.id })
      return true
    }
    emit('nocoins', { kind: 'gate', full: true })
    return false
  }
  function placeCannon(D) {
    const cost = D.costs.cannon, lane = laneOf(D.cx)
    if (D.cannons.length >= lv.maxCannons || D.cannons.some((c) => c.lane === lane)) { emit('nocoins', { kind: 'cannon', max: true }); return false }
    if (D.coins < cost) { emit('nocoins', { kind: 'cannon', cost }); return false }
    D.cannons.push({ lane, x: LN[lane] + (lane === 1 ? 1.1 : -Math.sign(LN[lane]) * 1.1), gun: M.cannon({ rate: lv.rate * 0.5, mult: 1 }), pend: 0, packT: 0, id: 200 + D.cannons.length })
    D.coins -= cost; D.costs.cannon = Math.round(cost * lv.growK)
    emit('place', { kind: 'cannon', x: LN[lane], lane, d: 0, cost })
    return true
  }
  function launch(D, lane, n, from) { if (n > 0) { D.ours.push({ id: uid++, lane, x: LN[lane], d: 1.2, n, seen: [], from }); emit('launch', { x: LN[lane], lane, n }) } }
  function stepDefend(dt, inp) {
    const D = S.def
    if (typeof inp.tx === 'number' && isFinite(inp.tx)) D.cx += clamp(inp.tx - D.cx, -12 * dt, 12 * dt)
    else D.cx += clamp(+inp.steer || 0, -1, 1) * 8 * dt
    D.cx = clamp(D.cx, LN[0], LN[LN.length - 1])
    if (inp.gate) placeGate(D)
    if (inp.cannon) placeCannon(D)
    // Пушки: поток пачками; на поле не больше lv.cap своих (пушки ждут).
    const onField = D.ours.reduce((a, o) => a + o.n, 0), room = onField < lv.cap
    D.pend += room ? D.gun.update(dt) : 0; D.packT -= dt
    if (D.packT <= 0 && D.pend >= 1) { D.packT = 0.35; launch(D, laneOf(D.cx), Math.floor(D.pend), 0); D.pend -= Math.floor(D.pend) }
    for (const c of D.cannons) { c.pend += room ? c.gun.update(dt) : 0; c.packT -= dt; if (c.packT <= 0 && c.pend >= 1) { c.packT = 0.5; launch(D, c.lane, Math.floor(c.pend), c.id); c.pend -= Math.floor(c.pend) } }
    waves(D, dt)
    // Свои вперёд через ворота своей полосы; враги к линии.
    for (const o of D.ours) {
      if (o.clash) continue
      const d0 = o.d
      o.d += DEF.OUR * dt
      for (const g of D.gates) {
        if (g.lane !== o.lane || !(d0 < g.d && o.d >= g.d) || o.seen.includes(g.id)) continue
        o.seen.push(g.id)
        const b = o.n
        o.n = Math.min(60, M.gate(o.n, g.g.op, g.g.v))
        emit('gate', { op: g.g.op, v: g.g.v, before: b, after: o.n, x: o.x, lane: o.lane, d: g.d, id: g.id, pack: true })
        if (o.n > b) emit('grow', { n: o.n - b, by: 'gate' })
      }
    }
    for (const f of D.foes) if (!f.clash) f.d -= DEF.FOE * f.speed * dt
    // Встречи в полосе: один на один с силой врага.
    for (const o of D.ours) o.clash = false
    for (const f of D.foes) f.clash = false
    for (const o of D.ours) {
      if (o.n <= 0) continue
      const ro = Math.min(1.4, fr(o.n))
      for (const f of D.foes) {
        if (f.n <= 0 || f.lane !== o.lane) continue
        const rf = Math.min(1.6, fr(f.n, 0.5))
        if (f.d - o.d > ro + rf + 0.3 || o.d - f.d > ro + rf + 1) continue
        o.clash = f.clash = true
        const [, b] = M.clash(Math.ceil(o.n / f.p), f.n, dt, 22 + 0.5 * Math.min(o.n, f.n))
        const k = f.n - b
        f.n = b; kill(k, f.e); D.coins += k
        f.acc = (f.acc || 0) + k * f.p
        const l = Math.min(o.n, Math.floor(f.acc)); f.acc -= l; o.n -= l
        if (!f.met) { f.met = true; emit('clash', { e: f.e, count: f.n + k, x: f.x, lane: f.lane, d: r1(f.d) }) }
        if (o.n <= 0) break
      }
    }
    // Великан: свои в его полосе гибнут о него, нанося урон; у линии он бьёт гарнизон.
    const G = D.giant
    if (G && G.hp > 0) {
      if (G.d > 1.6) G.d -= G.speed * dt
      for (const o of D.ours) {
        if (o.n <= 0 || o.lane !== G.lane || Math.abs(o.d - G.d) > 1.6 + fr(o.n)) continue
        o.clash = true
        const k = Math.min(o.n, Math.max(1, Math.ceil(26 * dt)))
        o.n -= k; G.hp = Math.max(0, G.hp - k * G.hit); bm.hit(G)
        if ((G.thud = (G.thud || 0) + k) >= 8) { G.thud = 0; emit('stomp', { x: G.x, d: G.d }) }
      }
      if (G.d <= 1.6) { G.acc += 5 * dt; const k = Math.min(D.garrison, Math.floor(G.acc)); if (k) { G.acc -= k; D.garrison -= k; lose(k, 'giant', G.x, 0); emit('breach', { n: k, giant: true, x: G.x }) } }
      if (G.hp <= 0) { bm.kill(G, 0); S.score += 200; D.coins += 20; emit('finalDown', { kind: 'giant' }) }
    }
    // Лучники линии: по ближнему врагу (до 10 м).
    const near = D.foes.filter((f) => f.n > 0 && f.d < 10).sort((a, b) => a.d - b.d)[0]
    if (near && D.garrison > 0) {
      D.archer += (0.6 + D.garrison * 0.025) * dt
      const k = Math.min(near.n, Math.floor(D.archer))
      if (k) { D.archer -= k; near.n -= k; kill(k, near.e); D.coins += k; emit('volley', { x: near.x, d: r1(near.d), n: k }) }
    } else D.archer = Math.min(D.archer, 1)
    // До логова: крепость получает урон, иначе пачка уходит за край (очки).
    for (const o of D.ours) {
      if (o.n > 0 && o.d >= DEF.LEN - 2) {
        if (D.fort && D.fort.hp > 0) { D.fort.hp = Math.max(0, D.fort.hp - o.n); bm.hit(D.fort); emit('fortHit', { n: o.n, x: o.x }) }
        else S.score += o.n
        o.n = 0
      }
    }
    // Прорыв: враги у линии бьют гарнизон.
    for (const f of D.foes) {
      if (f.n > 0 && f.d <= 0.6) {
        const k = Math.min(D.garrison, Math.ceil(f.n * f.p))
        D.garrison -= k; f.n = 0
        emit('breach', { n: k, x: f.x }); lose(k, 'breach', f.x, 0)
      }
    }
    // Слияние пачек одной полосы (меньше счёта и рисования) и уборка пустых.
    merge(D.ours, (a, b) => a.lane === b.lane && Math.abs(a.d - b.d) < 0.9, (a, b) => { a.n += b.n; for (const s of b.seen) if (!a.seen.includes(s)) a.seen.push(s) })
    merge(D.foes, (a, b) => a.e === b.e && a.lane === b.lane && Math.abs(a.d - b.d) < 1, (a, b) => { a.n += b.n })
    D.ours = D.ours.filter((o) => o.n > 0)
    D.foes = D.foes.filter((f) => f.n > 0)
    if (D.fort && D.fort.hp <= 0 && !D.fort.dead) { D.fort.dead = true; bm.kill(D.fort, 0); emit('finalDown', { kind: 'fortress' }) }
    if (D.garrison <= 0) { D.garrison = 0; return levelLost('breach') }
    if (D.fort ? D.fort.dead : D.wave >= lv.waves.length && !D.waveOn && !D.foes.length && !(D.giant && D.giant.hp > 0) && D.finalOn) levelWon()
  }
  function merge(list, near, join) {
    for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
      const A = list[a], B = list[b]
      if (A.n > 0 && B.n > 0 && !A.clash && !B.clash && near(A, B)) { join(A, B); B.n = 0 }
    }
  }
  // Волны: пачки по расписанию волны, пауза между волнами; финал в последней (у крепости волны по кругу).
  function waves(D, dt) {
    if (!D.waveOn) {
      if (D.wave >= lv.waves.length) {
        if (D.fort && D.fort.hp > 0) { D.wave = Math.max(0, lv.waves.length - 2); D.loop++ } else { D.finalOn = true; return }
      }
      D.gapT -= dt
      if (D.gapT > 0 && (D.foes.length || D.gapT > lv.gap * 0.5)) return
      D.waveOn = true; D.waveT = 0; D.spawned = 0
      const last = D.wave === lv.waves.length - 1
      emit('wave', { n: D.wave + 1, of: lv.waves.length, last })
      const F = lv.final
      if (last && F && !D.loop) {
        if (F.kind === 'giant') { D.giant = { hp: F.hp, max: F.hp, d: DEF.LEN, lane: F.lane, x: LN[F.lane], speed: F.speed, hit: F.hit, acc: 0 }; bm.boss(D.giant); emit('boss', { kind: 'giant', name: T.boss.name, hp: F.hp }) }
        if (F.kind === 'army') { for (let l = 0; l < 3; l++) spawnFoe(D, F.e, Math.round(F.n / 3), l, DEF.LEN + 2); emit('boss', { kind: 'army', name: enemy(F.e).name, hp: F.n }) }
      }
      if (D.fort && D.wave === 0 && !D.loop) emit('boss', { kind: 'fortress', name: T.fortress.name, hp: D.fort.max })
    }
    const W = lv.waves[D.wave]
    D.waveT += dt
    const k = 1 + 0.2 * D.loop
    while (D.spawned < W.packs.length && W.packs[D.spawned].at <= D.waveT) { const p = W.packs[D.spawned++]; spawnFoe(D, p.e, Math.round(p.n * k), p.lane, DEF.LEN) }
    if (D.spawned >= W.packs.length) { D.waveOn = false; D.wave++; D.gapT = lv.gap }
  }
  function spawnFoe(D, e, n, lane, d) { const E = enemy(e); lane = clamp(lane | 0, 0, LN.length - 1); if (n > 0) D.foes.push({ id: uid++, e: E.id, n, lane, x: LN[lane], d, p: E.power, speed: E.speed }) }

  // ---------- battle ----------
  function initBattle() {
    S.bat = {
      x: 0, d: BAT.HOME, n: lv.ours, form: 'line', charge: false, eng: null, line: lv.line, lineMax: lv.line, w: 1, acc: 0,
      regs: lv.regs.map((r) => ({ ...r, march: false, acc: 0, sacc: 0, n0: r.n })), reinf: lv.reinf.map((r) => ({ ...r, done: false })), fin: null, finAt: -1, spawnT: 14, rid: 50,
    }
  }
  function stepBattle(dt, inp) {
    const A = S.bat, HW = BAT.HW, t = S.t, Fm = FORM[A.form]
    if (typeof inp.tx === 'number' && isFinite(inp.tx)) A.x += clamp(inp.tx - A.x, -6 * Fm.speed * dt, 6 * Fm.speed * dt)
    else A.x += clamp(+inp.steer || 0, -1, 1) * 5 * Fm.speed * dt
    const ra = armyR(A)
    A.x = clamp(A.x, -HW + ra.x, HW - ra.x)
    const f = FORM_KEYS[inp.form] || (FORM[inp.form] ? inp.form : null)
    if (f && f !== A.form) { A.form = f; emit('form', { form: f }) }
    if (inp.attack && !A.charge) { A.charge = true; emit('charge', {}) }
    // Подкрепления по времени; у удержания новые полки врага каждые 14 с.
    for (const r of A.reinf) {
      if (r.done || t < r.at) continue
      r.done = true
      if (r.side === 'ours') { A.n += r.n; emit('reinforce', { side: 'ours', n: r.n }); emit('grow', { n: r.n, by: 'reinforce' }) }
      else { addReg(A, r.e, r.n); emit('reinforce', { side: 'foe', n: r.n }) }
    }
    if (lv.hold) { A.spawnT -= dt; if (A.spawnT <= 0 && t < lv.hold - 15) { A.spawnT = 16; const ids = Object.keys(T.enemies), n = Math.round(lv.ours * (0.18 + 0.02 * t / 10)); addReg(A, ids[A.rid % ids.length], n); emit('reinforce', { side: 'foe', n }) } }
    // Полки: ждут своего времени, потом идут к линии.
    for (const r of A.regs) if (r.n > 0 && !r.march && t >= r.at) { r.march = true; emit('march', { id: r.id }) }
    const live = A.regs.filter((r) => r.n > 0)
    // Финал после полков (кроме удержания).
    if (!A.fin && !lv.hold && !live.length && A.reinf.every((r) => r.done || r.side === 'ours')) {
      const F = lv.final
      A.fin = { ...F, id: 99, acc: 0, x: 0 }
      if (F.kind === 'army') { A.fin = null; addReg(A, F.e, F.n, 0, true); emit('boss', { kind: 'army', name: enemy(F.e).name, hp: F.n }) }
      else { A.fin.max = A.fin.hp; bm.boss(A.fin); emit('boss', { kind: F.kind, name: F.kind === 'giant' ? T.boss.name : T.fortress.name, hp: F.hp }) }
    }
    const regs = A.regs.filter((r) => r.n > 0)
    // Цель в своей полосе: ближний полк впереди, иначе великан или крепость.
    const lane = (r) => Math.abs(r.x - A.x) < ra.x + regR(r).x + 0.2
    const ahead = regs.filter((r) => lane(r) && r.d > A.d - 1).sort((a, b) => a.d - b.d)[0]
    const F = A.fin && A.fin.hp > 0 ? A.fin : null
    const target = ahead || (F && (F.kind === 'fortress' || Math.abs(F.x - A.x) < ra.x + 2) ? F : null)
    // Ход войска: в атаку к цели, без атаки назад к своему месту.
    A.eng = null
    if (target) {
      const tr = target === F ? (F.kind === 'fortress' ? 0.5 : 1.6) : regR(target).z
      if (target.d - A.d <= ra.z + tr + 0.4) A.eng = target
    }
    if (A.charge) {
      if (!target) { A.charge = false; emit('halt', {}) }
      else if (!A.eng) A.d = Math.min(target === F && F.kind === 'fortress' ? F.d - 7 : target.d, A.d + 4.4 * Fm.speed * dt)
    } else if (!A.eng && A.d > BAT.HOME) A.d = Math.max(BAT.HOME, A.d - 2.2 * dt)
    if (F && F.kind === 'fortress' && A.d >= F.d - 7.5) A.eng = F
    // Полки идут, если не в схватке; дойдя до линии, бьют её.
    for (const r of regs) {
      const rr = regR(r)
      const hit = lane(r) && r.d - A.d <= ra.z + rr.z + 0.4 && r.d - A.d > -ra.z - rr.z
      if (hit) { A.eng = A.eng || r; if (A.eng === r) r.d = Math.max(r.d, A.d + ra.z + rr.z + 0.4); continue }
      if (r.march) r.d -= r.speed * dt
      if (r.d <= 0.5) {
        const k = Math.min(A.line, Math.ceil(r.n * r.power))
        A.line -= k; r.n = 0
        emit('breach', { n: k, x: r1(r.x) }); lose(k, 'breach', r.x, 0)
      }
    }
    // Схватка: строй решает, кто платит больше.
    const E = A.eng
    if (E && E !== F) {
      if (!E.met) { E.met = true; emit('clash', { e: E.e, count: E.n, id: E.id }) }
      const [, b] = M.clash(Math.ceil(A.n / E.power), E.n, dt, (22 + 0.4 * Math.min(A.n, E.n)) * Fm.kill * (A.charge ? 1.15 : 1))
      const k = E.n - b
      E.n = b; kill(k, E.e); bm.hit(E)
      A.acc += k * E.power * Fm.loss * (A.charge ? 0.9 : 1)
      const l = Math.min(A.n, Math.floor(A.acc)); A.acc -= l; A.n -= l
      if (l) lose(l, 'clash', A.x, A.d)
      if (E.n <= 0) { emit('clashEnd', { id: E.id }); if (E.boss) emit('finalDown', { kind: 'army' }) }
    } else if (E && E === F) {
      if (F.kind === 'giant') {
        F.acc += F.kill * dt * (A.form === 'square' ? FORM.square.giant : 1.2)
        const l = Math.min(A.n, Math.floor(F.acc)); if (l) { F.acc -= l; A.n -= l; lose(l, 'giant', A.x, A.d); emit('stomp', { x: F.x, d: F.d }) }
      }
    }
    // Великан идёт к войску; крепость стреляет по тем, кто ближе 20 м.
    if (F && F.kind === 'giant' && A.eng !== F) { F.d = Math.max(A.d + ra.z + 1.6, F.d - F.speed * dt); F.x += clamp(A.x - F.x, -dt, dt); if (F.d <= 0.5) { A.line = 0 } }
    if (F && F.kind === 'fortress' && F.d - A.d < 20) {
      F.acc += F.fire * dt
      const l = Math.min(A.n, Math.floor(F.acc)); if (l) { F.acc -= l; A.n -= l; lose(l, 'fire', A.x, A.d); emit('arrows', { n: l }) }
    }
    // Огонь: не в рукопашной, по ближнему в полосе в пределах RANGE (крепость и великан тоже). Полк теряет
    // shooters(n)·0,035 бойцов в секунду (строй line сильнее, клин слабее), великан и крепость здоровье.
    if (!E || E === F) {
      const shootAt = ahead && ahead.d - A.d < BAT.RANGE ? ahead : F && F.d - A.d < BAT.RANGE + 6 ? F : null
      if (shootAt) {
        bm.hit(shootAt)
        if (shootAt === F) F.hp = Math.max(0, F.hp - squadDps(M, A.n, A.w, false) * Fm.shoot * dt)
        else {
          shootAt.sacc += shooters(A.n) * 0.035 * Fm.shoot * (1 + 0.25 * A.w) * dt / shootAt.power
          const k = Math.min(shootAt.n, Math.floor(shootAt.sacc))
          if (k) { shootAt.sacc -= k; shootAt.n -= k; kill(k, shootAt.e) }
        }
        S.shotT -= dt
        if (S.shotT <= 0) { S.shotT = 0.12; emit('shot', { kind: shootAt === F ? F.kind : 'regiment', id: shootAt.id, x: r1(shootAt.x), d: r1(shootAt.d), w: A.w }) }
      }
    }
    // Ответный огонь полков со стрелковым оружием (мушкет, лук, ружьё, бластер) в пределах 18 м.
    for (const r of regs) {
      if (r.n <= 0 || !RANGED.has(enemy(r.e).crowd.weapon) || r === E || r.d - A.d > 18 || !lane(r)) continue
      r.fire = (r.fire || 0) + shooters(r.n) * 0.02 * dt * (A.form === 'square' ? 0.8 : 1)
      const l = Math.min(A.n, Math.floor(r.fire))
      if (l) { r.fire -= l; A.n -= l; lose(l, 'fire', A.x, A.d); emit('arrows', { n: l, foe: true }) }
    }
    if (F && F.hp <= 0 && !F.dead) { F.dead = true; bm.kill(F, 0); emit('finalDown', { kind: F.kind }) }
    if (A.n <= 0) { A.n = 0; return levelLost('units') }
    if (A.line <= 0) { A.line = 0; return levelLost('breach') }
    if (lv.hold) { if (t >= lv.hold) levelWon(); return }
    const left = A.regs.some((r) => r.n > 0) || A.reinf.some((r) => !r.done && r.side === 'foe')
    if (!left && A.fin && A.fin.dead) levelWon()
    if (!left && !A.fin && lv.final.kind === 'army' && A.regs.some((r) => r.boss)) levelWon()
  }
  const FORM_KEYS = { 1: 'line', 2: 'wedge', 3: 'square' }
  function addReg(A, e, n, x, boss) {
    const E = enemy(e), lanes = [0, -4.6, 4.6, -2.3, 2.3]
    const r = { id: A.rid++, e: E.id, n, n0: n, x: x !== undefined ? x : lanes[A.rid % lanes.length], d: BAT.LEN + 2, at: S.t, speed: 1.5 * E.speed, power: E.power, march: true, acc: 0, sacc: 0, boss: !!boss }
    A.regs.push(r)
    return r
  }
  // Размер войска и полка в строю: полуширина x и полуглубина z.
  function armyR(A) {
    const n = Math.max(1, A.n), s = 0.62
    if (A.form === 'line') { const cols = Math.min(n, LINE_COLS); return { x: cols * s / 2 + 0.3, z: Math.ceil(n / cols) * s / 2 + 0.3 } }
    if (A.form === 'wedge') { const rows = Math.ceil(Math.sqrt(n)); return { x: rows * s / 2 + 0.3, z: rows * s / 2 + 0.3 } }
    const side = Math.ceil(Math.sqrt(n)); return { x: side * s * 0.45 + 0.3, z: side * s * 0.45 + 0.3 }
  }
  const regR = (r) => { const side = Math.ceil(Math.sqrt(Math.max(1, r.n))) * 0.55; return { x: Math.min(2.3, side / 2 + 0.3), z: Math.max(0.6, r.n * 0.3 / Math.min(2.3, side / 2 + 0.3) / 2 + 0.3) } }

  // ---------- точки проверки ----------
  // half: середина текущего уровня, danger: середина с малым отрядом (гарнизоном), boss: последний уровень перед
  // финалом, last: последний уровень с начала.
  function focus(name, level = 0) {
    if (!FOCUS.includes(name)) return false
    const last = T.levels - 1, at = name === 'boss' || name === 'last' ? last : Math.max(0, Math.min(last, level | 0))
    reset(at)
    if (name === 'last') return true
    if (T.mode === 'run') {
      const R = S.run, mid = name === 'boss' ? R.fin.d - 34 : lv.len * 0.5
      const it = S.items.find((x) => x.d >= mid) || S.items[S.items.length - 1]
      const c = name === 'boss' ? lv.plan.squad : it ? it.planC : lv.start
      R.d = mid; R.n = Math.max(1, Math.round(name === 'danger' ? c * 0.45 : c)); R.w = name === 'boss' ? lv.plan.weapon : Math.min(1, lv.plan.weapon); R.hero = name === 'boss' && lv.plan.hero
      for (const x of S.items) if (x.d < mid + 1) { x.used = true; x.got = true; x.dead = true; if (x.kind === 'enemies') x.count = 0 }
    } else if (T.mode === 'defend') {
      const D = S.def, k = name === 'boss' ? lv.waves.length - 1 : Math.floor(lv.waves.length / 2)
      D.wave = k; D.gapT = 1; D.coins = 25 + 5 * S.i
      if (name === 'danger') D.garrison = Math.max(3, Math.round(D.max * 0.35))
    } else {
      const A = S.bat
      if (name === 'boss') { for (const r of A.regs) r.n = 0; for (const r of A.reinf) r.done = true; A.n = Math.round(lv.ours * 0.75) }
      else { A.regs[0].n = 0; S.t = A.regs[1] ? A.regs[1].at - 2 : 10; if (name === 'danger') A.n = Math.round(A.n * 0.5) }
    }
    return true
  }

  // ---------- снимок ----------
  function snapshot() {
    if (!S) return { mode: T.mode, phase: 'none' }
    const base = { mode: T.mode, phase: S.phase, level: S.i + 1, levels: T.levels, t: r1(S.t), score: S.score, kills: S.kills, won: S.won, lost: S.lost, why: S.why, keep: lv.keep || 0, balance: bm.state(), final: lv.final ? lv.final.kind : '' }
    if (T.mode === 'run') {
      const R = S.run, reg = regionAt(lv, R.d, R.x), g = shape(R, reg), F = R.fin
      const items = []
      for (const it of S.items) {
        const dd = it.d - R.d
        if (dd < -2 || dd > 46) continue
        const o = { kind: it.kind, id: it.id, dd: r1(dd), d: r1(it.d) }
        if (it.kind === 'gate') Object.assign(o, { left: it.left, right: it.right, used: it.used })
        else if (it.kind === 'single' || it.kind === 'moving') Object.assign(o, { g: it.g, x: it.x, w: it.w, used: it.used, amp: it.amp, period: it.period, phase: it.phase })
        else if (it.kind === 'enemies') Object.assign(o, { x: r1(it.x), count: it.count, power: it.power, region: it.region || null })
        else if (it.kind === 'saw') Object.assign(o, { amp: it.amp, period: it.period, phase: it.phase })
        else if (it.kind === 'pit' || it.kind === 'hammer' || it.kind === 'wall') Object.assign(o, { a: it.a, b: it.b, len: it.len || 0, period: it.period || 0, phase: it.phase || 0, hp: r1(it.hp || 0), max: it.max || 0, dead: !!it.dead })
        else if (it.kind === 'crate') Object.assign(o, { x: it.x, w: it.w, hp: r1(it.hp), max: it.max, dead: it.dead, got: it.got, drop: it.drop.kind })
        else Object.assign(o, { x: it.x, got: it.got })
        items.push(o)
      }
      const segs = lv.segs.filter((s) => s.d1 > R.d - 2 && s.d0 < R.d + 46).map((s) => ({ kind: s.kind, d0: r1(s.d0 - R.d), d1: r1(s.d1 - R.d), hw: s.hw || lv.hw, div: s.div || 0 }))
      return Object.assign(base, {
        x: r1(R.x), d: r1(R.d), len: lv.len, progress: r2(clamp(R.d / lv.len, 0, 1)), n: R.n, count: R.n, w: R.w, hero: R.hero, shield: r1(R.shield), cannon: !!R.cannon, clash: !!R.clash,
        ax: r2(g.ax), reach: r2(Math.min(g.ax, Math.max(0.2, (reg.hi - reg.lo) / 2 - 0.6))), bz: r2(g.bz), lo: reg.lo, hi: reg.hi, hw: lv.hw, speed: lv.speed, dps: r1(squadDps(M, R.n, R.w, R.hero)), items, segs,
        boss: { kind: F.kind, dd: r1(F.d - R.d), hp: r1(F.kind === 'army' ? F.count : F.kind === 'stand' ? S.items.reduce((a, x) => a + (x.wave ? x.count : 0), 0) + (F.waves ? F.waves.slice(F.next || 0).reduce((a, x) => a + x.n, 0) : 0) : F.hp), max: F.max || lv.final.count || 0, dead: !!F.dead, wave: F.next || 0, waves: F.waves ? F.waves.length : 0 },
        danger: R.n < lv.start * 2 || F.d - R.d < 30,
      })
    }
    if (T.mode === 'defend') {
      const D = S.def, G = D.giant
      const sum = D.ours.reduce((a, o) => a + o.n, 0)
      return Object.assign(base, {
        x: r1(D.cx), lane: laneOf(D.cx), lanes: LN, n: D.garrison, count: D.garrison, garrison: D.garrison, max: D.max, field: sum, cap: lv.cap, coins: D.coins, costs: { ...D.costs }, placed: D.placed,
        cannons: D.cannons.map((c) => c.lane), wave: Math.min(lv.waves.length, D.wave + (D.waveOn ? 1 : 0)), waves: lv.waves.length, maxGates: lv.maxGates, maxCannons: lv.maxCannons, hw: DEF.HW, len: DEF.LEN, rate: lv.rate,
        gates: D.gates.map((g) => ({ lane: g.lane, d: g.d, g: g.g, own: !!g.own })),
        foes: D.foes.map((f) => [f.lane, r1(f.d), f.n, f.p]).sort((a, b) => a[1] - b[1]).slice(0, 30),
        ours: D.ours.map((o) => [o.lane, r1(o.d), o.n]).slice(0, 30),
        boss: G ? { kind: 'giant', hp: r1(G.hp), max: G.max, lane: G.lane, x: G.x, d: r1(G.d), dead: G.hp <= 0 } : D.fort ? { kind: 'fortress', hp: r1(D.fort.hp), max: D.fort.max, d: DEF.LEN, dead: !!D.fort.dead } : null,
        progress: r2(D.fort ? 1 - D.fort.hp / D.fort.max : (D.wave + (D.waveOn ? D.spawned / Math.max(1, lv.waves[D.wave] ? lv.waves[D.wave].packs.length : 1) : 0)) / lv.waves.length),
        danger: D.garrison < D.max * 0.4,
      })
    }
    const A = S.bat, F = A.fin, ra = armyR(A)
    return Object.assign(base, {
      x: r1(A.x), d: r1(A.d), n: A.n, count: A.n, form: A.form, charge: A.charge, engaged: !!A.eng, line: A.line, lineMax: A.lineMax, hw: BAT.HW, ax: r2(ra.x), az: r2(ra.z),
      regs: A.regs.filter((r) => r.n > 0).map((r) => ({ id: r.id, x: r1(r.x), d: r1(r.d), n: r.n, power: r.power, march: r.march, boss: !!r.boss, rx: r2(regR(r).x) })),
      boss: F ? { kind: F.kind, hp: r1(F.hp), max: F.max, x: r1(F.x), d: r1(F.d), dead: !!F.dead } : null,
      hold: lv.hold, left: lv.hold ? r1(Math.max(0, lv.hold - S.t)) : 0,
      progress: r2(lv.hold ? clamp(S.t / lv.hold, 0, 1) : 1 - A.regs.reduce((a, r) => a + Math.max(0, r.n), 0) / Math.max(1, A.regs.reduce((a, r) => a + r.n0, 0))),
      danger: A.n < lv.ours * 0.55 || A.line < A.lineMax * 0.4,
    })
  }

  reset(opt.level || 0)
  // Для своего кода (genre-crowd-extend.js) и стенда.
  const ext = {
    units(n) {
      if (!S || S.phase !== 'play') return ours()
      const k = Math.round(n)
      if (T.mode === 'run') { const b = S.run.n; S.run.n = Math.max(0, b + k); if (k > 0) emit('grow', { n: k, by: 'extra' }); else lose(b - S.run.n, 'extra', S.run.x, S.run.d) }
      else if (T.mode === 'defend') { const b = S.def.garrison; S.def.garrison = Math.max(0, Math.min(S.def.max * 2, b + k)); if (k > 0) emit('grow', { n: S.def.garrison - b, by: 'extra' }); else lose(b - S.def.garrison, 'extra', 0, 0) }
      else { const b = S.bat.n; S.bat.n = Math.max(0, b + k); if (k > 0) emit('grow', { n: k, by: 'extra' }); else lose(b - S.bat.n, 'extra', S.bat.x, S.bat.d) }
      if (ours() <= 0) levelLost('extra')
      return ours()
    },
    gate(g, at) {
      if (!S || S.phase !== 'play') return false
      if (T.mode === 'run') {
        const R = S.run, d = R.d + Math.max(6, Math.min(60, at && typeof at.ahead === 'number' ? at.ahead : 18)), id = 900 + uid++
        const it = Array.isArray(g) ? { kind: 'gate', left: g[0], right: g[1] } : { kind: 'single', g, x: at && typeof at.x === 'number' ? clamp(at.x, -lv.hw + 1.5, lv.hw - 1.5) : 0, w: lv.hw - 0.15 }
        S.items.push({ ...it, id, d, used: false, dead: false, got: false, acc: 0, extra: true })
        S.items.sort((a, b) => a.d - b.d)
        emit('place', { kind: 'gate', id, d, x: it.x || 0, extra: true })
        return true
      }
      if (T.mode === 'defend') {
        const D = S.def, d = at && typeof at.ahead === 'number' ? clamp(at.ahead, 6, DEF.LEN - 8) : 22, id = 900 + uid++
        const list = Array.isArray(g) ? [[0, g[0]], [2, g[1]]] : [[at && typeof at.x === 'number' ? laneOf(at.x) : laneOf(D.cx), g]]
        for (const [lane, gg] of list) D.gates.push({ lane, x: LN[lane], d, g: gg, id: id + lane / 10, own: true, extra: true })
        emit('place', { kind: 'gate', id, d, x: LN[list[0][0]], extra: true })
        return true
      }
      return false
    },
    spawn(e, n, at) {
      if (!S || S.phase !== 'play') return false
      const E = enemy(e), k = Math.max(1, Math.min(300, Math.round(n)))
      if (T.mode === 'run') {
        const R = S.run, d = R.d + Math.max(10, Math.min(60, at && typeof at.ahead === 'number' ? at.ahead : 26))
        S.items.push({ kind: 'enemies', id: 900 + uid++, d, x: 0, count: k, hp: Math.max(0.5, squadDps(M, R.n, R.w, R.hero) * 0.4), acc: 0, e: E.id, power: E.power, speed: 2.2 * E.speed, extra: true })
        S.items.sort((a, b) => a.d - b.d)
      } else if (T.mode === 'defend') spawnFoe(S.def, E.id, k, at && typeof at.x === 'number' ? laneOf(at.x) : 1, DEF.LEN)
      else addReg(S.bat, E.id, k, at && typeof at.x === 'number' ? clamp(at.x, -BAT.HW + 1, BAT.HW - 1) : undefined)
      emit('spawned', { e: E.id, n: k })
      return true
    },
    give(kind) {
      if (!S || S.phase !== 'play') return false
      if (T.mode === 'run') {
        const R = S.run
        if (kind === 'cannon') R.cannon = { left: Math.max(6, Math.round(R.n * 0.3 + 4)), gun: M.cannon({ rate: Math.max(1, (R.n * 0.3 + 4) / 6), mult: 1 }) }
        else if (kind === 'shield') R.shield = 6
        else if (kind === 'hero') R.hero = true
        else if (kind === 'weapon') R.w = Math.min(M.weapons.length - 1, R.w + 1)
        else return false
      } else if (T.mode === 'defend') {
        if (kind === 'cannon') { S.def.coins += S.def.costs.cannon; placeCannon(S.def) } else if (kind === 'coins') S.def.coins += 20; else if (kind === 'weapon') S.def.gun.rate *= 1.25; else return false
      } else if (kind === 'weapon') S.bat.w = Math.min(M.weapons.length - 1, S.bat.w + 1)
      else return false
      emit('bonus', { kind, extra: true })
      return true
    },
    win() { if (!S || S.phase !== 'play') return false; levelWon(); return S.phase === 'done' },
    lose() { if (!S || S.phase !== 'play') return false; levelLost('extra'); return true },
    speed(k) { if (S && S.run && typeof k === 'number' && isFinite(k)) S.run.k = clamp(k, 0.4, 2); return S && S.run ? S.run.k : 1 },
    score(n) { S.score = Math.max(0, S.score + Math.round(n)); return S.score },
  }
  return {
    T, step, snapshot, reset, focus, ext, FORM,
    get S() { return S }, get lv() { return lv }, get events() { return ev }, get meter() { return bm },
    shape: (R) => shape(R, regionAt(lv, R.d, R.x)), armyR: () => armyR(S.bat), regR, sawX,
  }
}
