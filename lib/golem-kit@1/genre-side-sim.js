/*
 * genre-side-sim.js: игра движка genre-side.js без DOM и Phaser: герой (бег, прыжок с запасом времени после края и
 * буфером нажатия, двойной прыжок, рывок, удар, подкат, присед, лестницы, пружины), клетки уровня (земля, платформы
 * насквозь снизу, кирпичи бьются головой и ударом, шипы, низ пропасти), движущиеся и падающие платформы, монеты,
 * предметы, сердца, контрольные точки, выход, финиш раннера, оружие бега со стрельбой, цели и победа. Враги, пули,
 * босс и волны в genre-side-foes.js. Всё состояние в S простыми данными: бот копирует его и проигрывает варианты
 * нажатий вперёд (genre-side-bot.js). Тот же код в браузере и в тестах на node.
 *
 *   const sim = createSim(T, lv, { seed })    // lv из makeLevel (genre-side-level.js)
 *   sim.step(dt, { x, up, down, jump, jumpHeld, attack, dash, fire }) -> события
 *
 * Движение и прыжок по Kenney Starter Kit 3D Platformer (MIT, (c) 2023 Kenney, полный текст в genre-side.js):
 * скорость догоняет ввод (lerp за dt * 10), гравитация копится, двойной прыжок почти той же силой, кирпич бьётся
 * снизу головой, падающая платформа сначала вздрагивает, потом падает с ускорением.
 */
import { TILE, SOLID, tileAt, extendLevel } from './genre-side-level.js'
import { GUNS } from './genre-side-theme.js'
import { foesStep, foeHit, bossStep, waveStep, startArena, spawnFoe } from './genre-side-foes.js'

const { E, G, P, B, H, S: SPK, L, X } = TILE
export const HERO = { hw: 0.3, h: 1.4, hc: 0.8, speed: 7, accel: 12, air: 7, g: 52, jump: 18.8, fall: 22, coyote: 0.1, buffer: 0.12, cut: 6, dash: 17, dashT: 0.17, dashCd: 0.5, climb: 4.5, spring: 27, stomp: 11, stompHi: 15 }
const RUN = { easy: 6.6, normal: 7.2, hard: 8 }
const FALL = { wait: 0.45, back: 3 }
const SCORE = { coin: 10, item: 50, kill: 100, boss: 2000 }

// Копия состояния для бота и точек проверки: массивы и вложенные объекты свои, числа как есть.
export function copyState(S) {
  const o = Array.isArray(S) ? new Array(S.length) : {}
  for (const k in S) { const v = S[k]; o[k] = v !== null && typeof v === 'object' ? copyState(v) : v }
  return o
}

export function createSim(T, lv, opts = {}) {
  let S, queue = []
  const quiet = !!opts.quiet, mode = T.mode, can = (a) => T.hero.can.includes(a) || (S && S.gift.includes(a))
  const emit = (e) => { if (!quiet) queue.push(e); return e }
  const rnd = () => { S.seed = (Math.imul(S.seed, 1664525) + 1013904223) >>> 0; return S.seed / 4294967296 }

  // ---------- клетки ----------
  const tAt = (c, r) => {
    if (S.lock && (c === S.lock.l || c === S.lock.r)) return G
    const t = tileAt(lv, c, r)
    return t === B && S.broken[c * lv.h + r] ? E : t
  }
  const solid = (c, r) => SOLID[tAt(c, r)]
  const ladder = (c, r) => tAt(c, r) === H
  // Опора сверху у строки r в столбце c: земля, платформа, верх лестницы.
  const ledge = (c, r) => { const t = tAt(c, r); return SOLID[t] || t === P || (t === H && tAt(c, r - 1) !== H) }

  // Платформы-сущности: движущиеся по косинусу, падающие после касания.
  function platAt(i, t) {
    const p = lv.plats[i]
    if (p.kind === 'move') { const k = 0.5 - 0.5 * Math.cos(((t + p.phase) * Math.PI * 2) / p.period); return [p.x + p.dx * k, p.y + p.dy * k] }
    const st = S.plats[i]
    return [p.x, p.y + (st ? st.dy : 0)]
  }
  const platOn = (i) => { const p = lv.plats[i], st = S.plats[i]; return p.kind === 'move' || !st || st.dy < lv.h + 3 }

  // ---------- движение ящика по клеткам ----------
  // o: { x, y (ноги), vx, vy }; hw половина ширины, hh рост. Шаг меньше клетки.
  function moveX(o, dx, hw, hh) {
    o.x += dx
    const top = Math.floor(o.y - hh + 0.02), bot = Math.floor(o.y - 0.02)
    if (dx > 0) { const c = Math.floor(o.x + hw); for (let r = top; r <= bot; r++) if (solid(c, r)) { o.x = c - hw - 0.001; return c } }
    if (dx < 0) { const c = Math.floor(o.x - hw); for (let r = top; r <= bot; r++) if (solid(c, r)) { o.x = c + 1 + hw + 0.001; return c } }
    return null
  }
  // Вниз: земля и опоры сверху (кроме drop); вверх: голова о землю. { land, bump: [c, r] }.
  function moveY(o, dy, hw, hh, drop) {
    const y0 = o.y
    o.y += dy
    const c0 = Math.floor(o.x - hw + 0.02), c1 = Math.floor(o.x + hw - 0.02)
    if (dy > 0) {
      const r = Math.floor(o.y)
      if (r > Math.floor(y0 - 1e-6)) for (let c = c0; c <= c1; c++) {
        const t = tAt(c, r)
        if (SOLID[t] || (!drop && y0 <= r + 0.02 && (t === P || (t === H && tAt(c, r - 1) !== H)))) { o.y = r; return { land: true } }
      }
    } else if (dy < 0) {
      const r = Math.floor(o.y - hh)
      if (r < Math.floor(y0 - hh + 1e-6)) for (let c = c0; c <= c1; c++) if (solid(c, r)) { o.y = r + 1 + hh; return { bump: [c, r] } }
    }
    return {}
  }
  // Стоит ли ящик на опоре (клетки или платформы).
  function support(o, hw) {
    const r = Math.floor(o.y + 0.02)
    if (Math.abs(o.y - r) > 0.03) return false
    for (let c = Math.floor(o.x - hw + 0.02); c <= Math.floor(o.x + hw - 0.02); c++) if (ledge(c, r)) return true
    return false
  }

  function reset(seed) {
    queue = []
    const sp = lv.spawn
    S = {
      t: 0, over: false, won: false, lost: false, why: '', winT: 0,
      hero: { x: sp.x, y: sp.y, vx: 0, vy: 0, face: 1, ground: true, on: -1, coy: 0, buf: 0, air: 0, held: false, sprung: false, dashT: 0, dashCd: 0, dashed: false, atkT: 0, atkCd: 0, hurtT: 0, slideT: 0, duck: false, climb: false, drop: 0, dead: 0, fireCd: 0, gun: 0, guns: [0], mag: T.weapons.map((w) => GUNS[w.type].mag), reload: 0, aim: 0, blocked: 0, boost: 0, prevY: sp.y },
      lives: T.hero.lives, coins: 0, items: 0, kills: 0, score: 0, dist: 0, timeLeft: lv.time || 0, check: { x: sp.x, y: sp.y }, checkI: -1,
      taken: { c: [], i: [], h: [], g: [] }, broken: {}, plats: [], foes: [], bullets: [], lock: null, arena: -1, done: [], wave: null, boss: null,
      gift: [], seed: (seed || 1) >>> 0 || 1, speed: mode === 'run' ? RUN[T.world.difficulty] : 0, medals: 0, needT: 0, bossDown: false,
    }
  }

  // ---------- урон и падение ----------
  function hurt(from, why) {
    const Hh = S.hero
    if (Hh.hurtT > 0 || Hh.dashT > 0 || Hh.dead > 0 || S.over) return false
    S.lives--; Hh.hurtT = 1.3
    if (mode !== 'run') { Hh.vx = (Hh.x < from ? -1 : 1) * 6; Hh.vy = -9; Hh.ground = false; Hh.on = -1; Hh.climb = false }
    emit({ type: 'hurt', why, lives: S.lives, x: Hh.x, y: Hh.y - 0.7 })
    if (S.lives <= 0) end(false, why)
    return true
  }
  function fall(why) {
    const Hh = S.hero
    if (Hh.dead > 0 || S.over) return
    S.lives--
    emit({ type: 'fall', why, lives: S.lives, x: Hh.x, y: Math.min(Hh.y, lv.h) })
    if (S.lives <= 0) { end(false, 'fall'); return }
    Hh.dead = 0.8
  }
  // Возврат: к контрольной точке (раннер: на твёрдую землю впереди). Арена отпирается, босс и волна заново.
  function respawn() {
    const Hh = S.hero
    let x = S.check.x, y = S.check.y
    if (mode === 'run') {
      for (let c = Math.floor(Hh.x) + 2; c < lv.w + 400; c++) {
        if (c > lv.w - 6) extendLevel(lv, c + 40)
        let ok = true, r0 = -1
        for (let k = 0; k < 3 && ok; k++) { let r = 0; while (r < lv.h && tAt(c + k, r) === E) r++; if (r >= lv.h || !SOLID[tAt(c + k, r)] || r < 2) ok = false; else if (r0 < 0) r0 = r; else if (r !== r0) ok = false }
        if (ok) { x = c + 0.5; y = r0; break }
      }
    }
    Object.assign(Hh, { x, y, vx: 0, vy: 0, ground: true, on: -1, air: 0, dashed: false, climb: false, dead: 0, hurtT: 1.4, slideT: 0, blocked: 0, prevY: y })
    if (S.lock) { S.lock = null; S.arena = -1; S.wave = null; if (S.boss && !S.bossDown) S.boss = null; S.foes.forEach((f) => { if (f && f.spawned) f.alive = false }) }
    lv.plats.forEach((p, i) => { if (p.kind === 'fall') S.plats[i] = null })
    emit({ type: 'respawn', x, y })
  }
  function end(won, why) {
    if (S.over) return
    S.over = true; S.won = won; S.lost = !won; S.why = why || ''
    if (won) S.score += 500 + S.lives * 100 + Math.round(S.timeLeft * 10)
    emit({ type: won ? 'won' : 'lost', why: S.why })
  }

  // ---------- герой ----------
  function heroBox() { const Hh = S.hero, hh = Hh.slideT > 0 || Hh.duck ? HERO.hc : HERO.h; return { x0: Hh.x - HERO.hw, x1: Hh.x + HERO.hw, y0: Hh.y - hh, y1: Hh.y, hh } }
  function breakBrick(c, r, by) {
    const k = c * lv.h + r
    if (tileAt(lv, c, r) !== B || S.broken[k]) return false
    S.broken[k] = 1
    emit({ type: 'brick', x: c + 0.5, y: r + 0.5, by })
    if (lv.bricks[k] === 'coin') { S.coins++; S.score += SCORE.coin; emit({ type: 'coin', x: c + 0.5, y: r - 0.4, n: S.coins }) }
    return true
  }

  function heroStep(h, inp) {
    const Hh = S.hero
    Hh.prevY = Hh.y
    if (Hh.dead > 0) { Hh.dead -= h; if (Hh.dead <= 0) respawn(); return }
    for (const k of ['hurtT', 'dashCd', 'atkCd', 'fireCd', 'drop', 'boost']) if (Hh[k] > 0) Hh[k] = Math.max(0, Hh[k] - h)
    const run = mode === 'run', ix = run ? 1 : inp.x || 0
    // Опора везёт.
    if (Hh.ground && Hh.on >= 0) {
      const [x1, y1] = platAt(Hh.on, S.t), [x0, y0] = platAt(Hh.on, S.t - h)
      if (platOn(Hh.on)) { moveX(Hh, x1 - x0, HERO.hw, HERO.h); Hh.y += y1 - y0 } else { Hh.on = -1; Hh.ground = false }
    }
    // Лестница: вверх у лестницы, вниз с её верха.
    const cx = Math.floor(Hh.x)
    if (!Hh.climb && !run && Hh.dashT <= 0) {
      if ((inp.up && (ladder(cx, Math.floor(Hh.y - 0.1)) || ladder(cx, Math.floor(Hh.y - 0.9)))) || (inp.down && Hh.ground && ladder(cx, Math.floor(Hh.y + 0.1)))) { Hh.climb = true; Hh.ground = false; Hh.on = -1; Hh.vx = 0; Hh.vy = 0; Hh.air = 0; Hh.dashed = false }
    }
    if (Hh.climb) {
      Hh.x += (cx + 0.5 - Hh.x) * Math.min(1, h * 14)
      if (inp.jump) { Hh.climb = false; Hh.vy = -HERO.jump * 0.75; Hh.vx = ix * HERO.speed; emit({ type: 'jump', x: Hh.x, y: Hh.y }) } else {
        const v = ((inp.down ? 1 : 0) - (inp.up ? 1 : 0)) * HERO.climb
        if (v < 0) {
          let r = Math.floor(Hh.y - 0.001)
          while (ladder(cx, r - 1)) r--
          const hb = moveY(Hh, v * h, HERO.hw, HERO.h)
          if (Hh.y <= r) { Hh.y = r; Hh.climb = false; Hh.ground = true; Hh.vy = 0 }
          else if (hb.bump) Hh.climb = false
        } else if (v > 0) {
          const st = moveY(Hh, v * h, HERO.hw, HERO.h, true)
          const r = Math.floor(Hh.y)
          if (st.land || ledge(cx, r) && !ladder(cx, r) && Math.abs(Hh.y - r) < 0.15) { Hh.y = r; Hh.climb = false; Hh.ground = true }
        }
        if (Hh.climb && !ladder(cx, Math.floor(Hh.y + 0.02)) && !ladder(cx, Math.floor(Hh.y - 0.6))) Hh.climb = false
        if (Hh.climb) { Hh.vy = 0; return }
      }
    }
    // Ход: скорость догоняет ввод; раннер бежит сам и быстрее.
    if (run) {
      const sp = Math.min(12.5, S.speed * (1 + 0.55 * Math.min(1, S.dist / 700)) + (Hh.boost > 0 ? 4 : 0))
      Hh.vx = sp
    } else if (Hh.dashT <= 0) {
      const duck = mode === 'gun' && inp.down && Hh.ground
      const want = duck ? 0 : ix * HERO.speed
      Hh.vx += (want - Hh.vx) * Math.min(1, h * (Hh.ground ? HERO.accel : HERO.air))
      Hh.duck = duck
    }
    if (ix > 0.2) Hh.face = 1; else if (ix < -0.2) Hh.face = -1
    // Прыжок: буфер нажатия, запас после края, двойной в воздухе.
    if (inp.jump && !(inp.down && Hh.ground && Hh.on < 0 && ledgeKind() === P)) Hh.buf = HERO.buffer
    else if (Hh.buf > 0) Hh.buf -= h
    if (inp.jump && inp.down && Hh.ground && ledgeKind() === P) { Hh.drop = 0.25; Hh.ground = false; Hh.on = -1; Hh.y += 0.05 }
    Hh.coy = Hh.ground ? HERO.coyote : Hh.coy - h
    if (Hh.buf > 0 && Hh.slideT <= 0) {
      if (Hh.ground || Hh.coy > 0) { Hh.vy = -HERO.jump; Hh.ground = false; Hh.on = -1; Hh.coy = 0; Hh.buf = 0; Hh.air = 0; Hh.sprung = false; Hh.duck = false; emit({ type: 'jump', x: Hh.x, y: Hh.y }) }
      else if (can('double') && Hh.air < 1 && Hh.dashT <= 0) { Hh.vy = -HERO.jump * 0.92; Hh.air++; Hh.buf = 0; Hh.sprung = false; emit({ type: 'jump', double: true, x: Hh.x, y: Hh.y }) }
    }
    Hh.held = !!inp.jumpHeld
    if (!Hh.held && !Hh.sprung && Hh.vy < -HERO.cut) Hh.vy = -HERO.cut
    // Рывок: на земле и раз за прыжок.
    if (inp.dash && can('dash') && Hh.dashCd <= 0 && (Hh.ground || !Hh.dashed) && Hh.slideT <= 0) { Hh.dashT = HERO.dashT; Hh.dashCd = HERO.dashCd; if (!Hh.ground) Hh.dashed = true; Hh.vy = 0; emit({ type: 'dash', x: Hh.x, y: Hh.y, face: Hh.face }) }
    if (Hh.dashT > 0) { Hh.dashT -= h; Hh.vx = Hh.face * HERO.dash; Hh.vy = 0 }
    // Подкат раннера (и вниз в воздухе: быстрее вниз).
    if (run) {
      if (inp.down && Hh.ground && Hh.slideT <= 0) { Hh.slideT = 0.6; Hh.slid = 0; emit({ type: 'slide', x: Hh.x, y: Hh.y }) }
      // Кнопка зажата: подкат длится, но не дольше 1.3 с.
      if (inp.down && Hh.slideT > 0 && Hh.slideT < 0.15 && (Hh.slid += h) < 1.3) Hh.slideT = 0.15
      if (inp.down && !Hh.ground && Hh.vy < 14) Hh.vy = 14
    }
    if (Hh.slideT > 0) { Hh.slideT -= h; if (Hh.slideT <= 0 && !roomToStand()) Hh.slideT = 0.05 }
    if (Hh.duck && !inp.down && !roomToStand()) Hh.duck = true
    // Удар.
    if (inp.attack && can('attack') && Hh.atkCd <= 0) { Hh.atkT = 0.16; Hh.atkCd = 0.32; emit({ type: 'attack', x: Hh.x, y: Hh.y, face: Hh.face }) }
    if (Hh.atkT > 0) { Hh.atkT -= h; heroAttack() }
    // Тяжесть и шаг по клеткам.
    if (Hh.dashT <= 0) { Hh.vy = Math.min(HERO.fall, Hh.vy + HERO.g * h) }
    const hh = Hh.slideT > 0 || Hh.duck ? HERO.hc : HERO.h
    const wall = moveX(Hh, Hh.vx * h, HERO.hw, hh)
    if (wall !== null) { if (run) Hh.blocked += h; Hh.vx = mode === 'run' ? Hh.vx : 0 } else Hh.blocked = 0
    const wasGround = Hh.ground, vy0 = Hh.vy
    const st = moveY(Hh, Hh.vy * h, HERO.hw, hh, Hh.drop > 0)
    let landed = !!st.land
    if (st.bump) { Hh.vy = Math.max(0, Hh.vy); const [c, r] = st.bump; breakBrick(c, r, 'head') || emit({ type: 'bump', x: Hh.x, y: r + 1 }) }
    // Платформы-сущности: опора сверху.
    if (!landed && Hh.vy >= 0 && Hh.drop <= 0) {
      for (let i = 0; i < lv.plats.length; i++) {
        if (!platOn(i)) continue
        const p = lv.plats[i], [px, py] = platAt(i, S.t), [, pPrev] = platAt(i, S.t - h)
        if (Math.abs(px - Hh.x) > p.w + 2) continue
        if (Hh.x + HERO.hw > px && Hh.x - HERO.hw < px + p.w && Hh.prevY <= pPrev + 0.05 && Hh.y >= py - 0.001) { Hh.y = py; landed = true; Hh.on = i; break }
      }
    }
    if (landed) {
      if (!wasGround && vy0 > 6) emit({ type: 'land', x: Hh.x, y: Hh.y, hit: vy0 })
      Hh.vy = 0; Hh.ground = true; Hh.air = 0; Hh.dashed = false; Hh.sprung = false
      if (st.land) Hh.on = -1
    } else if (Hh.ground) {
      // Сошёл с края: опоры нет.
      const onPlat = Hh.on >= 0 && platOn(Hh.on) && (() => { const [px, py] = platAt(Hh.on, S.t), p = lv.plats[Hh.on]; return Math.abs(Hh.y - py) < 0.05 && Hh.x + HERO.hw > px && Hh.x - HERO.hw < px + p.w })()
      if (!onPlat && !support(Hh, HERO.hw)) { Hh.ground = false; Hh.on = -1 }
      else if (!onPlat) Hh.on = -1
      if (Hh.ground) Hh.vy = 0
    }
    // Падающая платформа под ногами: отсчёт.
    if (Hh.ground && Hh.on >= 0 && lv.plats[Hh.on].kind === 'fall') {
      const st2 = S.plats[Hh.on] || (S.plats[Hh.on] = { touch: 0, fall: false, dy: 0, vy: 0, back: 0 })
      if (!st2.touch) emit({ type: 'platShake', i: Hh.on, x: Hh.x, y: Hh.y })
      st2.touch = st2.touch || 0.001
    }
    // Раннер упёрся в стену: как падение, дальше с твёрдой земли.
    if (run && Hh.blocked > 0.25) { Hh.blocked = 0; fall('wall') }
  }
  const ledgeKind = () => { const Hh = S.hero, r = Math.floor(Hh.y + 0.02); return tAt(Math.floor(Hh.x), r) }
  function roomToStand() { const Hh = S.hero; for (let c = Math.floor(Hh.x - HERO.hw + 0.02); c <= Math.floor(Hh.x + HERO.hw - 0.02); c++) for (let r = Math.floor(Hh.y - HERO.h + 0.02); r < Math.floor(Hh.y - 0.02); r++) if (solid(c, r)) return false; return true }
  // Удар перед героем: враги, босс, кирпичи.
  function heroAttack() {
    const Hh = S.hero, f = Hh.face, x0 = f > 0 ? Hh.x : Hh.x - 1.5, x1 = f > 0 ? Hh.x + 1.5 : Hh.x
    const box = { x0, x1, y0: Hh.y - 1.35, y1: Hh.y - 0.1 }
    foeHit(C, box, 'attack', mode === 'gun' ? 60 : 1)
    for (let c = Math.floor(x0); c <= Math.floor(x1); c++) for (let r = Math.floor(box.y0); r <= Math.floor(box.y1); r++) if (tAt(c, r) === B) breakBrick(c, r, 'attack')
  }

  // ---------- оружие (бег со стрельбой) ----------
  function gunStep(h, inp) {
    const Hh = S.hero
    if (!T.weapons.length || Hh.dead > 0) return
    const w = T.weapons[Hh.gun], g = GUNS[w.type]
    if (Hh.reload > 0) { Hh.reload -= h; if (Hh.reload <= 0) { Hh.mag[Hh.gun] = g.mag; emit({ type: 'reloaded' }) } return }
    Hh.aim = inp.up && !Hh.climb ? -1 : 0
    if (!inp.fire || Hh.fireCd > 0 || Hh.climb) return
    Hh.fireCd += 1 / g.rate
    const ang = Hh.aim ? (Hh.face > 0 ? -Math.PI / 4 : -Math.PI * 3 / 4) : Hh.face > 0 ? 0 : Math.PI
    const mx = Hh.x + Math.cos(ang) * 0.7, my = Hh.y - (Hh.duck ? 0.42 : 0.72) + Math.sin(ang) * 0.5
    for (let k = 0; k < g.pellets; k++) {
      const a = ang + (rnd() - 0.5) * 2 * g.spread
      S.bullets.push({ x: mx, y: my, vx: Math.cos(a) * g.speed, vy: Math.sin(a) * g.speed, dmg: g.dmg, life: 0.85, foe: false, blast: g.blast || 0 })
    }
    if (Hh.fireCd < 0) Hh.fireCd = 0
    emit({ type: 'shoot', x: mx, y: my, ang, gun: w.type })
    Hh.mag[Hh.gun]--
    if (Hh.mag[Hh.gun] <= 0) { Hh.reload = g.reload; emit({ type: 'reload', time: g.reload }) }
  }

  // ---------- мир ----------
  function platsStep(h) {
    lv.plats.forEach((p, i) => {
      if (p.kind !== 'fall') return
      const st = S.plats[i]
      if (!st || !st.touch) return
      if (!st.fall) { st.touch += h; if (st.touch > FALL.wait) { st.fall = true; emit({ type: 'platFall', i }) } }
      else if (st.dy < lv.h + 3) { st.vy += 15 * h; st.dy += st.vy * h; if (st.dy >= lv.h + 3) st.back = FALL.back }
      else if ((st.back -= h) <= 0) { S.plats[i] = null; emit({ type: 'platBack', i }) }
    })
  }
  const overlap = (bx, x, y, r) => x + r > bx.x0 && x - r < bx.x1 && y + r > bx.y0 && y - r < bx.y1
  function pickups() {
    const Hh = S.hero, bx = heroBox(), near = (o) => Math.abs(o.x - Hh.x) < 2
    lv.coins.forEach((o, i) => { if (!S.taken.c[i] && near(o) && overlap(bx, o.x, o.y, 0.35)) { S.taken.c[i] = 1; S.coins++; S.score += SCORE.coin; emit({ type: 'coin', x: o.x, y: o.y, n: S.coins }) } })
    lv.items.forEach((o, i) => { if (!S.taken.i[i] && near(o) && overlap(bx, o.x, o.y, 0.4)) { S.taken.i[i] = 1; S.items++; S.score += SCORE.item; emit({ type: 'item', x: o.x, y: o.y, n: S.items, need: lv.need }) } })
    lv.hearts.forEach((o, i) => { if (!S.taken.h[i] && near(o) && overlap(bx, o.x, o.y, 0.4)) { S.taken.h[i] = 1; S.lives = Math.min(T.hero.lives + 1, S.lives + 1); emit({ type: 'heart', x: o.x, y: o.y, lives: S.lives }) } })
    lv.guns.forEach((o, i) => { if (!S.taken.g[i] && near(o) && overlap(bx, o.x, o.y, 0.5)) { S.taken.g[i] = 1; if (!Hh.guns.includes(o.k)) Hh.guns.push(o.k); Hh.gun = o.k; Hh.reload = 0; Hh.mag[o.k] = GUNS[T.weapons[o.k].type].mag; emit({ type: 'weapon', x: o.x, y: o.y, k: o.k, name: T.weapons[o.k].name }) } })
    lv.checks.forEach((o, i) => { if (i > S.checkI && Hh.x >= o.x - 0.5 && Math.abs(Hh.y - o.y) < 3) { S.checkI = i; S.check = { x: o.x, y: o.y }; emit({ type: 'checkpoint', x: o.x, y: o.y, n: i + 1 }) } })
    for (const s of lv.springs) if (Hh.vy >= 0 && Math.abs(Hh.x - s.x) < 0.65 && Hh.y >= s.y - 0.45 && Hh.y <= s.y + 0.05) { Hh.vy = -HERO.spring; Hh.ground = false; Hh.on = -1; Hh.sprung = true; Hh.air = 0; Hh.dashed = false; emit({ type: 'spring', x: s.x, y: s.y }) }
    for (const b of lv.boosts) if (Hh.boost <= 1.6 && Math.abs(Hh.x - b.x) < 0.7 && Math.abs(Hh.y - b.y) < 0.3) { Hh.boost = 2; emit({ type: 'boost', x: b.x, y: b.y }) }
  }
  function hazards() {
    const Hh = S.hero, bx = heroBox()
    if (Hh.y - bx.hh > lv.h + 0.5) { fall('pit'); return }
    for (let c = Math.floor(bx.x0); c <= Math.floor(bx.x1); c++) for (let r = Math.floor(bx.y0); r <= Math.floor(bx.y1 - 0.01); r++) {
      const t = tAt(c, r)
      if (t === L && bx.y1 > r + 0.3) { fall(lv.hazard); return }
      if (t === SPK && bx.y1 > r + 0.45) { if (hurt(c + 0.5, 'spikes') && mode !== 'run') { Hh.vy = -12; Hh.vx = -Hh.face * 3 } return }
    }
    for (const z of lv.hazards) if (Math.abs(z.x - Hh.x) < 2 && bx.x1 > z.x && bx.x0 < z.x + z.w && bx.y1 > z.y && bx.y0 < z.y + z.h) hurt(z.x, z.kind)
  }
  function goals(h) {
    const Hh = S.hero, g = T.goal
    S.dist = Math.max(S.dist, Math.round(Hh.x - lv.spawn.x))
    if (lv.endless && Hh.x > lv.w - 40) extendLevel(lv, Hh.x + 80)
    if (g.type === 'time' && lv.time) { S.timeLeft = Math.max(0, S.timeLeft - h); if (S.timeLeft <= 0) { end(false, 'time'); return } }
    if (S.winT > 0) { S.winT -= h; if (S.winT <= 0) end(true, 'boss') ; return }
    if (g.type === 'collect' && S.items >= lv.need && lv.need > 0) { end(true, 'collect'); return }
    if (g.type === 'kills' && S.kills >= lv.need && lv.need > 0) { end(true, 'kills'); return }
    if (g.type === 'endless' && S.dist >= lv.need * (S.medals + 1)) { S.medals++; emit({ type: 'medal', n: lv.need * S.medals }) }
    if (mode === 'run' && lv.finish && !lv.endless && Hh.x >= lv.finish) { end(true, 'finish'); return }
    const ex = lv.exit
    if (ex && mode !== 'run' && Math.abs(Hh.x - ex.x) < 0.8 && Math.abs(Hh.y - ex.y) < 1.2) {
      if (g.type === 'collect' && S.items < lv.need) { if (S.needT <= 0) { S.needT = 2; emit({ type: 'need', n: lv.need - S.items }) } }
      else if (g.type === 'kills' && S.kills < lv.need) { if (S.needT <= 0) { S.needT = 2; emit({ type: 'need', n: lv.need - S.kills }) } }
      else end(true, 'exit')
    }
    if (S.needT > 0) S.needT -= h
  }
  function bulletsStep(h) {
    const out = []
    for (const b of S.bullets) {
      b.life -= h
      const n = Math.max(1, Math.ceil((Math.abs(b.vx) + Math.abs(b.vy)) * h / 0.4))
      let gone = b.life <= 0
      for (let k = 0; k < n && !gone; k++) {
        b.x += (b.vx * h) / n; b.y += (b.vy * h) / n
        const t = tAt(Math.floor(b.x), Math.floor(b.y))
        if (SOLID[t]) { gone = true; if (!b.foe && t === B) breakBrick(Math.floor(b.x), Math.floor(b.y), 'shot'); emit({ type: 'impact', x: b.x, y: b.y, foe: b.foe }); if (b.blast) blast(b) ; break }
        if (b.foe) { const bx = heroBox(); if (overlap(bx, b.x, b.y, 0.12)) { gone = true; hurt(b.x, 'shot') } }
        else if (foeHit(C, { x0: b.x - 0.15, x1: b.x + 0.15, y0: b.y - 0.15, y1: b.y + 0.15 }, 'shot', b.dmg)) { gone = true; if (b.blast) blast(b) }
      }
      if (!gone && (b.y > lv.h + 2 || b.y < -6)) gone = true
      if (!gone) out.push(b)
    }
    S.bullets = out
  }
  function blast(b) { emit({ type: 'blast', x: b.x, y: b.y, r: b.blast }); foeHit(C, { x0: b.x - b.blast, x1: b.x + b.blast, y0: b.y - b.blast, y1: b.y + b.blast }, 'blast', b.dmg * 0.7, true) }

  function tick(h, inp) {
    S.t += h
    platsStep(h)
    heroStep(h, inp)
    if (mode === 'gun') gunStep(h, inp)
    if (S.over) return
    if (S.hero.dead <= 0) { pickups(); hazards() }
    if (lv.arenas.length) startArena(C)
    foesStep(C, h)
    if (S.boss) bossStep(C, h)
    if (S.wave) waveStep(C, h)
    bulletsStep(h)
    goals(h)
  }

  // Контекст для genre-side-foes.js.
  const C = { T, lv, mode, HERO, get S() { return S }, emit, rnd, tAt, solid, moveX, moveY, support, hurt, heroBox, end, overlap, score: SCORE }

  reset(opts.seed)
  const api = {
    T, lv, quiet,
    get S() { return S },
    reset,
    // Шаг игры: внутри по 1/60 с (не крупнее 1/30), ввод нажатий только в первом.
    step(dt, inp = {}) {
      if (S.over) return api.flush()
      const n = Math.max(1, Math.ceil(dt / (1 / 30) - 1e-6)), h = dt / n
      for (let i = 0; i < n && !S.over; i++) tick(h, i ? { ...inp, jump: false, attack: false, dash: false } : inp)
      return api.flush()
    },
    // События с прошлого шага (и от своих действий между шагами).
    flush() { const out = queue; queue = []; return out },
    save: () => copyState(S),
    load(s) { S = copyState(s) },
    // Поставить героя на твёрдую землю у столбца x (ищет вперёд), там же контрольная точка.
    place(x) {
      for (let c = Math.max(1, Math.floor(x)); c < lv.w - 2; c++) {
        let r = 0
        while (r < lv.h && tAt(c, r) === E) r++
        if (r > 1 && r < lv.h && SOLID[tAt(c, r)] && SOLID[tAt(c + 1, r)] && tAt(c, r - 1) === E && tAt(c, r - 2) === E) {
          Object.assign(S.hero, { x: c + 0.5, y: r, vx: 0, vy: 0, ground: true, on: -1, climb: false, prevY: r })
          S.check = { x: c + 0.5, y: r }
          S.checkI = lv.checks.reduce((a, ch, i) => (ch.x <= c + 0.5 ? i : a), -1)
          return true
        }
      }
      return false
    },
    snapshot() {
      const Hh = S.hero, b = S.boss
      return {
        t: S.t, x: Hh.x, y: Hh.y, vx: Hh.vx, vy: Hh.vy, ground: Hh.ground, climb: Hh.climb, face: Hh.face, lives: S.lives, coins: S.coins, items: S.items, need: lv.need,
        kills: S.kills, dist: S.dist, timeLeft: S.timeLeft, score: S.score, arena: S.arena, wave: S.wave ? S.wave.w + 1 : 0,
        boss: b ? { hp: b.hp, max: b.max, x: b.x, move: b.move } : null, gun: T.weapons.length ? T.weapons[Hh.gun].type : null, ammo: T.weapons.length ? Hh.mag[Hh.gun] : null,
        foes: S.foes.filter((f) => f && f.alive).length, won: S.won, lost: S.lost, over: S.over, why: S.why,
      }
    },
    platAt, heroBox, tAt, emit, C,
    // Для своего кода игры (game.act): враг темы k в точке, урон герою, конец уровня.
    spawn(k, x, y) { const f = spawnFoe(C, k, x, y, true); return !!f },
    hurtBy(n) { for (let i = 0; i < n && !S.over; i++) { S.hero.hurtT = 0; hurt(S.hero.x - S.hero.face, 'act') } },
    finish(won, why) { end(!!won, why || 'act') },
  }
  return api
}
