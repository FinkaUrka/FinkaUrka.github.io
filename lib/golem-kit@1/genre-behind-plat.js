/*
 * genre-behind-plat.js: игра режима «3D-платформер» движка genre-behind.js без DOM и three: герой (бег, прыжок
 * с запасом времени и буфером, двойной прыжок), платформы (движущиеся везут, падающие падают и возвращаются,
 * батут), шипы, враги (ходят, прыгают, летают; на голову прыгнуть, колючку обойти), предметы и сердца,
 * контрольные точки, падение вниз (лава, вода, яд, пропасть), камера за спиной по ходу уровня, цели (собрать
 * N, до выхода или вершины, на время), победа и поражение. Тот же код в браузере и в тестах на node.
 *
 *   const sim = createPlat(T, level, { seed })   // level из makeLevel (genre-behind-level.js)
 *   sim.step(dt, { x, y, jump, turn }) -> события   (x, y как Golem.input.axis: y вниз = назад)
 *   sim.ext: для своего кода (genre-behind-extend.js): выдать, положить предмет, свой враг, прыжок, скорость,
 *            урон, победить врага, исход. Свои предметы S.extra, свои враги S.xfoes (вид рисует их сам).
 *
 * Движение и прыжок по Kenney Starter Kit 3D Platformer (MIT, (c) 2023 Kenney, полный текст в genre-behind.js):
 * скорость догоняет ввод (lerp за delta * 10), ход от поворота камеры, гравитация копится, прыжок задаёт её
 * со знаком минус, двойной прыжок той же силой, сжатие при прыжке и посадке, падающая платформа: толчок
 * масштабом и падение с ускорением. Запас времени (coyote) и буфер прыжка как в M.obby (mech.js).
 */
import { camAngle } from './genre-camera.js'

export const HERO = { speed: 6, jump: 9, g: 28, r: 0.35, h: 1.3, coyote: 0.11, buffer: 0.13, accel: 11, air: 6 }
const FALL = { wait: 0.45, back: 3.5 }
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

export function createPlat(T, lv, opts = {}) {
  const G = T.goal
  // Камера темы сверху или в изометрии: угол постоянный, ход от него же (стик «вверх» это вверх по экрану).
  const FIX = T.camera && T.camera !== 'behind' ? camAngle(T.camera) : null
  let S, queue
  const emit = (e) => { queue.push(e); return e }
  // Точка в осях платформы: вдоль (d, вперёд по ходу) и поперёк (w).
  const local = (p, x, z) => {
    const dx = x - p.cx, dz = z - p.cz, c = Math.cos(p.yaw), s = Math.sin(p.yaw)
    // Вперёд (-sin, -cos), вправо (cos, -sin).
    return [dx * c - dz * s, -(dx * s + dz * c)]
  }
  const inside = (p, x, z, m) => {
    if (p.shape === 'round') return Math.hypot(x - p.cx, z - p.cz) < p.r + m
    const [u, v] = local(p, x, z)
    return Math.abs(u) < p.w / 2 + m && Math.abs(v) < p.d / 2 + m
  }

  function reset(seed) {
    queue = []
    S = {
      t: 0, won: false, lost: false, over: false, hp: T.lives, got: 0, coins: 0, score: 0, deaths: 0, stomps: 0, check: 0, timeLeft: G.type === 'time' ? G.time : 0,
      hero: { x: lv.spawn.x, y: lv.spawn.y, z: lv.spawn.z, vx: 0, vy: 0, vz: 0, ground: 0, onGround: true, jumps: 0, coyote: 0, buf: 0, face: 0, hurtT: 0, respawnT: 0, airT: 0 },
      camYaw: 0, camOff: 0, ri: 0, seed: seed || 1,
      plats: lv.plats.map((p) => ({ cx: p.x, cy: p.y, cz: p.z, dx: 0, dy: 0, dz: 0, on: true, fallT: 0, falling: false, vy: 0, backT: 0 })),
      items: lv.items.map(() => true), coinsOn: lv.coins.map(() => true),
      foes: lv.foes.map((f) => foeState(f)),
      extra: [], xfoes: [], speedK: 1,
    }
    S.camYaw = camAt(0)
    kin(0)
  }
  function foeState(f) { const p = lv.plats[f.plat]; return { alive: true, x: p.x, y: p.y, z: p.z, u: 0, vy: 0, hopT: 1 + f.phase % 1.5, face: p.yaw, deadT: 0 } }
  // Направление хода от платформы маршрута i к следующей.
  const camAt = (i) => (FIX === null ? heading(i) : FIX)
  function heading(i) {
    const a = lv.plats[lv.route[Math.min(i, lv.route.length - 2)]], b = lv.plats[lv.route[Math.min(i + 1, lv.route.length - 1)]]
    return Math.atan2(-(b.x - a.x), -(b.z - a.z))
  }
  const P = (id) => ({ ...lv.plats[id], ...S.plats[id] })

  // Платформы: движущиеся по косинусу (как в M.obby), падающие после касания, возврат упавших.
  function kin(h) {
    lv.plats.forEach((p, i) => {
      const st = S.plats[i], ox = st.cx, oy = st.cy, oz = st.cz
      if (p.move) {
        const k = 0.5 - 0.5 * Math.cos(((S.t + p.move.phase) * Math.PI * 2) / p.move.period)
        st.cx = p.x + p.move.x * k; st.cy = p.y + p.move.y * k; st.cz = p.z + p.move.z * k
      }
      if (p.fall) {
        if (st.fallT > 0 && !st.falling) { st.fallT += h; if (st.fallT > FALL.wait) { st.falling = true; emit({ type: 'platFall', id: i }) } }
        if (st.falling) { st.vy += 15 * h; st.cy -= st.vy * h; if (st.cy < lv.floorY - 4 && st.on) { st.on = false; st.backT = FALL.back } }
        if (!st.on && (st.backT -= h) <= 0) { Object.assign(st, { cx: p.x, cy: p.y, cz: p.z, on: true, fallT: 0, falling: false, vy: 0 }); emit({ type: 'platBack', id: i }) }
      }
      st.dx = st.cx - ox; st.dy = st.cy - oy; st.dz = st.cz - oz
    })
  }
  const pl = (i) => { const p = lv.plats[i], st = S.plats[i]; return { shape: p.shape, w: p.w, d: p.d, r: p.r, h: p.h, yaw: p.yaw, cx: st.cx, cz: st.cz, top: st.cy, on: st.on, id: i, p, st } }

  function hurt(from, why) {
    const H = S.hero
    if (H.hurtT > 0 || S.over) return
    S.hp--; H.hurtT = 1.4
    const dx = H.x - from[0], dz = H.z - from[1], d = Math.hypot(dx, dz) || 1
    H.vx = (dx / d) * 4; H.vz = (dz / d) * 4; H.vy = 5.5; H.onGround = false; H.ground = null; H.jumps = 1
    emit({ type: 'hurt', why, hp: S.hp, at: [H.x, H.y, H.z], extra: why === 'extra' })
    if (S.hp <= 0) end(false, why)
  }
  function fall() {
    const H = S.hero
    S.deaths++; S.hp--
    emit({ type: 'fall', at: [H.x, Math.max(H.y, lv.floorY), H.z], hp: S.hp })
    if (S.hp <= 0) { end(false, 'fall'); return }
    H.respawnT = 0.8
  }
  function respawn() {
    const H = S.hero, id = lv.plats.findIndex((p) => p.check === S.check), p = pl(id < 0 ? 0 : id)
    Object.assign(H, { x: p.cx, y: p.top, z: p.cz, vx: 0, vy: 0, vz: 0, ground: p.id, onGround: true, jumps: 0, hurtT: 1.2, respawnT: 0 })
    const ri = lv.route.indexOf(p.id)
    if (ri >= 0) { S.ri = ri; S.camYaw = camAt(ri) }
    // Упавшие платформы и враги участка возвращаются: путь снова проходим.
    lv.plats.forEach((q, i) => { if (q.fall) Object.assign(S.plats[i], { cx: q.x, cy: q.y, cz: q.z, on: true, fallT: 0, falling: false, vy: 0 }) })
    emit({ type: 'respawn', at: [H.x, H.y, H.z] })
  }
  function end(won, why) {
    if (S.over) return
    S.over = true; S.won = won; S.lost = !won
    S.score += won ? 500 + S.hp * 100 + Math.round(S.timeLeft * 10) : 0
    emit({ type: won ? 'won' : 'lost', why })
  }

  function tick(h, inp) {
    S.t += h
    kin(h)
    const H = S.hero
    if (H.hurtT > 0) H.hurtT -= h
    if (G.type === 'time') { S.timeLeft -= h; if (S.timeLeft <= 0) { S.timeLeft = 0; end(false, 'time'); return } }
    if (H.respawnT > 0) { H.respawnT -= h; if (H.respawnT <= 0) respawn(); return }
    // Камера: за спиной по ходу уровня, Q и E поворачивают (поворот сам уходит назад).
    if (FIX === null) {
      S.camOff = clamp(S.camOff + (inp.turn || 0) * 2.2 * h, -Math.PI, Math.PI)
      if (!inp.turn) S.camOff *= 1 - Math.min(1, h * 0.35)
      S.camYaw = wrapA(S.camYaw + wrapA(heading(S.ri) + S.camOff - S.camYaw) * Math.min(1, h * 1.6))
    } else S.camYaw = FIX
    // Опора везёт.
    if (H.onGround && H.ground != null) { const st = S.plats[H.ground]; H.x += st.dx; H.y += st.dy; H.z += st.dz }
    // Ход от камеры: вперёд (-sin, -cos), вправо (cos, -sin).
    let ax = clamp(inp.x || 0, -1, 1), ay = clamp(inp.y || 0, -1, 1)
    const len = Math.hypot(ax, ay)
    if (len > 1) { ax /= len; ay /= len }
    const c = Math.cos(S.camYaw), s = Math.sin(S.camYaw)
    const wx = ax * c + -ay * -s, wz = ax * -s + -ay * -c
    const k = Math.min(1, (H.onGround ? HERO.accel : HERO.air) * h)
    if (H.hurtT < 1.1) { H.vx += (wx * HERO.speed * S.speedK - H.vx) * k; H.vz += (wz * HERO.speed * S.speedK - H.vz) * k }
    if (Math.abs(wx) + Math.abs(wz) > 0.1) H.face = Math.atan2(-wx, -wz)
    // Прыжок: буфер нажатия и запас времени после края; в воздухе второй прыжок той же силой.
    H.buf = inp.jump ? HERO.buffer : Math.max(0, H.buf - h)
    H.coyote = H.onGround ? HERO.coyote : Math.max(0, H.coyote - h)
    if (H.buf > 0) {
      if (H.coyote > 0 && H.jumps === 0) { H.vy = HERO.jump; H.jumps = 1; H.buf = 0; H.coyote = 0; H.onGround = false; H.ground = null; emit({ type: 'jump', double: false, at: [H.x, H.y, H.z] }) }
      else if (!H.onGround && H.jumps < 2 && inp.jump) { H.vy = HERO.jump; H.jumps = 2; H.buf = 0; emit({ type: 'jump', double: true, at: [H.x, H.y, H.z] }) }
    }
    if (!H.onGround) { H.vy = Math.max(H.vy - HERO.g * h, -32); H.airT += h }
    // Ход по горизонтали со стенками платформ (бок платформы выше ног держит).
    H.x += H.vx * h; H.z += H.vz * h
    for (let i = 0; i < lv.plats.length; i++) {
      const p = pl(i)
      if (!p.on || p.top - H.y < 0.3 || p.top - p.h > H.y + HERO.h) continue
      if (!inside(p, H.x, H.z, HERO.r)) continue
      if (p.shape === 'round') { const dx = H.x - p.cx, dz = H.z - p.cz, d = Math.hypot(dx, dz) || 1, push = p.r + HERO.r - d; H.x += (dx / d) * push; H.z += (dz / d) * push; continue }
      const [u, v] = local(p, H.x, H.z), pu = p.w / 2 + HERO.r - Math.abs(u), pv = p.d / 2 + HERO.r - Math.abs(v)
      const cs = Math.cos(p.yaw), sn = Math.sin(p.yaw)
      if (pu < pv) { const m = Math.sign(u) * pu; H.x += cs * m; H.z += -sn * m } else { const m = Math.sign(v) * pv; H.x += -sn * m; H.z += -cs * m }
    }
    // По вертикали: посадка на верх (с запасом по краю), удар головой о низ, батут подбрасывает.
    const before = H.y, after = H.y + H.vy * h
    let land = null
    if (!H.onGround) {
      for (let i = 0; i < lv.plats.length; i++) {
        const p = pl(i)
        if (!p.on) continue
        if (H.vy <= 0) {
          if (before >= p.top - Math.max(0.06, Math.abs(p.st.dy) + 0.02) && after <= p.top && inside(p, H.x, H.z, HERO.r * 0.5) && (!land || p.top > land.top)) land = p
        } else if (before + HERO.h <= p.top - p.h + 0.02 && after + HERO.h > p.top - p.h && inside(p, H.x, H.z, -0.05)) { H.vy = 0 }
      }
      if (land) {
        if (land.p.bounce) { H.y = land.top; H.vy = Math.sqrt(2 * HERO.g * land.p.bounce); H.jumps = 1; const ri = lv.route.indexOf(land.id); if (ri > S.ri) S.ri = ri; emit({ type: 'bounce', id: land.id, at: [H.x, H.y, H.z] }) }
        else { const hit = -H.vy; H.y = land.top; H.vy = 0; H.onGround = true; H.ground = land.id; H.jumps = 0; emit({ type: 'land', id: land.id, hit, airT: H.airT, at: [H.x, H.y, H.z] }); H.airT = 0; touch(land) }
      } else H.y = after
    } else {
      const p = pl(H.ground)
      if (!p.on || !inside(p, H.x, H.z, HERO.r * 0.5)) { H.onGround = false; H.ground = null }
      else { H.y = p.top; touch(p) }
    }
    if (H.onGround) spikesOn(pl(H.ground))
    foes(h)
    pickups()
    if (H.y < lv.floorY) { fall(); return }
    if (S.over) return
    // Цель.
    if ((G.type === 'exit' || G.type === 'time') && H.onGround && H.ground === lv.exit.plat && Math.hypot(H.x - lv.exit.x, H.z - lv.exit.z) < 1.8) { emit({ type: 'exit' }); end(true, 'exit') }
    if (G.type === 'collect' && S.got >= G.count) { emit({ type: 'allItems' }); end(true, 'collect') }
    if (S.t > 900) end(false, 'time')
  }
  // Опора под ногами: падающая включает отсчёт, контрольная точка сохраняет, ход камеры по маршруту.
  function touch(p) {
    const st = p.st
    if (p.p.fall && st.fallT === 0) { st.fallT = 1e-4; emit({ type: 'platShake', id: p.id }) }
    if (p.p.check > S.check) { S.check = p.p.check; emit({ type: 'check', n: p.p.check, at: [p.cx, p.top, p.cz] }) }
    const ri = lv.route.indexOf(p.id)
    if (ri > S.ri || (ri >= 0 && ri < S.ri - 1)) S.ri = ri
  }
  function spikesOn(p) {
    const H = S.hero
    for (const sp of lv.spikes) {
      if (sp.plat !== p.id) continue
      const [, v] = local(p, H.x, H.z)
      if (Math.abs(v - sp.at) < sp.depth / 2 + HERO.r * 0.6) { hurt([H.x + Math.sin(p.yaw) * (v - sp.at), H.z + Math.cos(p.yaw) * (v - sp.at)], 'spikes'); return }
    }
  }
  // Враги: ходят по своей платформе туда-обратно, прыгун подпрыгивает, летун парит; топтать сверху.
  function foes(h) {
    lv.foes.forEach((f, i) => foe(f, S.foes[i], i, h))
    // Свои враги (act.spawn) после врагов уровня: номера дальше.
    S.xfoes.forEach((x, k) => foe(x.f, x.st, lv.foes.length + k, h))
  }
  function foe(f, st, i, h) {
    const H = S.hero
    if (!st.alive) { st.deadT += h; return }
    const p = pl(f.plat), fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw)
    st.u = (f.mid || 0) + Math.sin(S.t * f.speed / Math.max(1, f.range) + f.phase) * f.range
    st.face = Math.cos(S.t * f.speed / Math.max(1, f.range) + f.phase) > 0 ? p.yaw : p.yaw + Math.PI
    st.x = p.cx + fx * st.u; st.z = p.cz + fz * st.u
    let base = p.top
    if (f.kind === 'hopper') { st.hopT -= h; if (st.hopT <= 0 && st.vy === 0 && st.y <= base + 1e-3) { st.vy = 6.5; st.hopT = 1.6 } st.vy -= HERO.g * h; st.y = Math.max(base, st.y + st.vy * h); if (st.y <= base) { st.y = base; st.vy = 0 } }
    else if (f.kind === 'flyer') st.y = base + 1.9 + Math.sin(S.t * 2 + f.phase) * 0.35
    else st.y = base
    if (H.respawnT > 0) return
    const dx = H.x - st.x, dz = H.z - st.z, d = Math.hypot(dx, dz), top = st.y + 0.9
    if (d > HERO.r + 0.55 || H.y > top + 0.1 || H.y + HERO.h < st.y) return
    // Снизу головой в летуна: только отскок, без урона.
    if (H.y + 1 < st.y) { if (H.vy > 0) H.vy = 0; return }
    // Сверху на врага: падая (ноги выше трети его роста) или выше его середины; колючку топтать нельзя.
    if (((H.vy < 0 && H.y > st.y + 0.3) || H.y > st.y + 0.6) && f.kind !== 'spiky') {
      st.alive = false; st.deadT = 0; S.stomps++; S.score += 50
      H.vy = HERO.jump * 0.85; H.jumps = 1; H.onGround = false; H.ground = null
      emit({ type: 'stomp', i, kind: f.kind, at: [st.x, top, st.z] })
    } else hurt([st.x, st.z], f.kind === 'spiky' ? 'spiky' : 'foe')
  }
  function pickups() {
    const H = S.hero, cy = H.y + HERO.h * 0.5
    lv.items.forEach((it, i) => {
      if (!S.items[i] || Math.hypot(H.x - it.x, H.z - it.z) > 0.95 || Math.abs(cy - it.y) > 1.05) return
      S.items[i] = false
      take(it.kind === 'heart' ? 'heart' : 'item', [it.x, it.y, it.z], i)
    })
    lv.coins.forEach((it, i) => {
      if (!S.coinsOn[i] || Math.hypot(H.x - it.x, H.z - it.z) > 0.9 || Math.abs(cy - it.y) > 1.05) return
      S.coinsOn[i] = false
      take('coin', [it.x, it.y, it.z], i)
    })
    // Свои предметы (act.spawn): один раз.
    for (const it of S.extra) {
      if (!it.on || Math.hypot(H.x - it.x, H.z - it.z) > 0.95 || Math.abs(cy - it.y) > 1.05) continue
      it.on = false
      take(it.kind, [it.x, it.y, it.z], -1)
    }
  }
  // Подбор: предмет цели, сердце (жизнь, не больше lives + 2), монета. extra: выдал свой код (act.give).
  function take(kind, at, i, extra) {
    if (kind === 'heart') { S.hp = Math.min(T.lives + 2, S.hp + 1); emit({ type: 'heart', at, hp: S.hp, extra: !!extra }); return }
    if (kind === 'coin') { S.coins++; S.score += 10; emit({ type: 'coin', at, i, extra: !!extra }); return }
    S.got++; S.score += 100
    emit({ type: 'item', at, i, n: S.got, extra: !!extra })
  }

  function step(dt, inp = {}) {
    if (!S.over) {
      let left = clamp(dt, 0, 0.1), first = true
      while (left > 1e-6 && !S.over) { const h = Math.min(1 / 60, left); tick(h, first ? inp : { ...inp, jump: false }); first = false; left -= h }
    } else { S.t += dt; kin(Math.min(dt, 0.1)) }
    const out = queue
    queue = []
    return out
  }

  function snapshot() {
    const H = S.hero, r = (v) => Math.round(v * 100) / 100
    const near = (x, z, m) => Math.hypot(x - H.x, z - H.z) < m
    return {
      mode: 'platform', t: r(S.t), won: S.won, lost: S.lost, goal: G.type, need: G.count || 0, got: S.got, hp: S.hp, coins: S.coins, score: S.score, timeLeft: r(S.timeLeft), check: S.check,
      x: r(H.x), y: r(H.y), z: r(H.z), vx: r(H.vx), vy: r(H.vy), vz: r(H.vz), ground: H.onGround ? H.ground : -1, jumps: H.jumps, hurt: H.hurtT > 0, respawn: H.respawnT > 0, camYaw: r(S.camYaw), ri: S.ri, route: lv.route.length,
      plats: S.plats.map((p, i) => (near(p.cx, p.cz, 16) ? [i, r(p.cx), r(p.cy), r(p.cz), p.on && !p.falling ? 1 : 0] : null)).filter(Boolean),
      foes: S.foes.map((f, i) => (f.alive && near(f.x, f.z, 14) ? [i, r(f.x), r(f.y), r(f.z), lv.foes[i].kind] : null))
        .concat(S.xfoes.map(({ f, st }, k) => (st.alive && near(st.x, st.z, 14) ? [lv.foes.length + k, r(st.x), r(st.y), r(st.z), f.kind] : null))).filter(Boolean),
      items: lv.items.map((it, i) => (S.items[i] ? 1 : 0)),
      balance: { levelTime: r(S.t), deaths: S.deaths, hp: S.hp, stomps: S.stomps, items: S.got, win: S.won },
    }
  }

  // Точки проверки: перед первым врагом или шипами, середина (вторая контрольная точка), перед выходом.
  const firstDanger = lv.route.findIndex((id) => lv.foes.some((f) => f.plat === id) || lv.spikes.some((s) => s.plat === id))
  const checks = lv.plats.filter((p) => p.check > 0)
  const focusNames = [...(firstDanger > 0 ? ['danger'] : []), ...(checks.length ? ['half'] : []), 'end']
  function focus(name) {
    if (!focusNames.includes(name)) return false
    reset(opts.seed || 1)
    let id
    if (name === 'danger') id = lv.route[firstDanger - 1]
    else if (name === 'half') id = checks[Math.floor((checks.length - 1) / 2)].id
    else id = lv.route[lv.route.length - 2]
    const p = lv.plats[id]
    // Пройденное до точки засчитывается: контрольная точка, предметы позади.
    for (const q of lv.plats) if (q.check > S.check && lv.route.indexOf(q.id) <= lv.route.indexOf(id)) S.check = q.check
    const ri = lv.route.indexOf(id)
    lv.items.forEach((it, i) => { if (it.kind === 'goal' && lv.route.indexOf(it.plat) >= 0 && lv.route.indexOf(it.plat) < ri) { S.items[i] = false; S.got++ } })
    if (G.type === 'collect' && S.got >= G.count) { S.got = G.count - 1 }
    Object.assign(S.hero, { x: p.x, y: p.y, z: p.z, ground: id, onGround: true })
    S.ri = ri; S.camYaw = camAt(ri)
    if (G.type === 'time') S.timeLeft = Math.max(20, G.time * (1 - ri / lv.route.length) + 10)
    queue = []
    return true
  }

  // Для своего кода (genre-behind-extend.js).
  const KINDS = ['item', 'coin', 'heart']
  // Платформа под точкой (x, z) или ближайшая по горизонтали.
  function platAt(x, z) {
    let best = -1, bd = Infinity
    lv.plats.forEach((p, i) => { const q = pl(i); if (!q.on) return; const d = inside(q, x, z, 0) ? 0 : Math.hypot(x - q.cx, z - q.cz); if (d < bd) { bd = d; best = i } })
    return best
  }
  // Точка впереди героя: следующая платформа маршрута.
  const ahead = () => { const q = pl(lv.route[Math.min(lv.route.length - 1, S.ri + 1)]); return { x: q.cx, z: q.cz } }
  const ext = {
    give: (kind) => { if (!KINDS.includes(kind) || S.over) return false; const H = S.hero; take(kind, [H.x, H.y + 1, H.z], -1, true); return true },
    // Предмет в точке (над платформой под ней; y по желанию) или над следующей платформой.
    put(kind, at) {
      if (!KINDS.includes(kind)) return null
      const a = at || ahead(), id = platAt(a.x, a.z)
      if (id < 0) return null
      const it = { id: S.extra.length + 1, kind, x: a.x, y: a.y !== undefined ? a.y : pl(id).top + 0.9, z: a.z, on: true }
      S.extra.push(it)
      return it
    },
    // Свой враг на платформе под точкой (или на следующей): ходит по ней туда-обратно. Номер врага или -1.
    foe(kind, at, def) {
      const a = at || ahead(), id = platAt(a.x, a.z)
      if (id < 0) return -1
      const p = lv.plats[id], half = p.shape === 'round' ? p.r : p.d / 2
      const [, v] = local(pl(id), a.x, a.z)
      const f = { plat: id, kind, def: def || 0, mid: clamp(v, -half + 0.8, half - 0.8), range: Math.max(0.3, Math.min(1.6, half - 1.2)), speed: kind === 'spiky' ? 1 : 1.4, phase: S.t }
      S.xfoes.push({ f, st: foeState(f) })
      return lv.foes.length + S.xfoes.length - 1
    },
    // Победить врага номер i (уровня или свой): как прыжок на голову, без отскока героя.
    kill(i) {
      const x = i < lv.foes.length ? { f: lv.foes[i], st: S.foes[i] } : S.xfoes[i - lv.foes.length]
      if (!x || !x.st || !x.st.alive || S.over) return false
      x.st.alive = false; x.st.deadT = 0; S.stomps++; S.score += 50
      emit({ type: 'stomp', i, kind: x.f.kind, at: [x.st.x, x.st.y + 0.9, x.st.z], extra: true })
      return true
    },
    jump(k) { const H = S.hero; if (S.over || H.respawnT > 0) return false; H.vy = HERO.jump * k; H.onGround = false; H.ground = null; H.jumps = 1; emit({ type: 'jump', double: false, at: [H.x, H.y, H.z], extra: true }); return true },
    speed(k) { S.speedK = k; return k },
    damage: () => { const H = S.hero, was = S.hp; hurt([H.x + 0.01, H.z], 'extra'); return S.hp < was },
    heal(n) { if (S.over) return false; S.hp = Math.min(T.lives + 2, S.hp + n); return true },
    win: () => { if (S.over) return false; end(true, 'extra'); return true },
    lose: () => { if (S.over) return false; end(false, 'extra'); return true },
  }
  const sim = { get S() { return S }, level: lv, reset, step, snapshot, focus, focusNames, heading, local, inside, pl, ext }
  reset(opts.seed || 1)
  return sim
}
