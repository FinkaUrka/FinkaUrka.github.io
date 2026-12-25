/*
 * genre-side-foes.js: враги, босс и волны движка genre-side.js без DOM (часть genre-side-sim.js, контекст C оттуда).
 *
 * Враги: walker ходит и разворачивается у края, hopper прыгает к герою, flyer летает восьмёркой (в бою со стрельбой
 * подлетает и стреляет), shooter стреляет по прямой, если видит героя (в бою подходит на выстрел), charger замечает,
 * замирает и бросается, spiky ходит, сверху его не взять. На голову прыгают (кроме колючих), бьют ударом, стреляют.
 * Враги просыпаются, когда герой рядом. Босс на арене (вход запирается): приёмы темы по кругу: charge (таран до стены,
 * потом оглушён), jump (прыжок к герою, удар по земле), shoot (веер), summon (подмога), rain (дождь с неба по меткам),
 * fly (взлёт, полёт над героем, удар сверху). Волны бега со стрельбой: группы [секунда, враг, сколько, откуда] по
 * часам арены, следующая раньше, если поле пусто (как M.waves в blocks.js); цель «победи N» крутит последнюю арену.
 */
const BODY = { blob: [0.42, 0.8], beast: [0.55, 0.95], bug: [0.5, 0.72], bird: [0.45, 0.7], fish: [0.5, 0.7], robot: [0.42, 1.05], drone: [0.45, 0.7], ghost: [0.42, 1.05], soldier: [0.32, 1.38], skeleton: [0.32, 1.38], plant: [0.4, 1.05], mouse: [0.45, 0.62], rat: [0.55, 0.68] }
const GUN_HP = { walker: 40, hopper: 40, flyer: 30, shooter: 50, charger: 60, spiky: 60 }
const SPEED = { easy: 0.8, normal: 1, hard: 1.2 }
const FLY_BODY = new Set(['bird', 'drone', 'ghost', 'fish'])
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

// Размер врага: половина ширины и рост в клетках. Бой со стрельбой: не ниже клетки, чтобы пуля в грудь доставала.
export function foeDims(f, gun) {
  let d
  if (f && f.px) { const fr = f.px.frames[0], a = fr[0].length / fr.length; d = [clamp(0.45 * a, 0.25, 0.7), f.kind === 'shooter' ? 1.3 : 0.95] }
  else d = BODY[(f && f.look && f.look.body) || 'blob'] || BODY.blob
  return gun && f.kind !== 'flyer' ? [d[0], Math.max(1, d[1])] : d
}

function makeFoe(C, spec, spawned) {
  const f = C.T.enemies[spec.k] || C.T.enemies[0], [hw, hh] = foeDims(f, C.mode === 'gun')
  const hp = C.mode === 'gun' ? Math.round(GUN_HP[f.kind] * f.hp) : Math.max(1, Math.round(f.hp))
  return { k: spec.k, kind: f.kind, x: spec.x, y: spec.y, hx: spec.x, hy: spec.y, vx: 0, vy: 0, face: spec.dir || -1, hp, max: hp, alive: true, dead: 0, hurtT: 0, t: (spec.x * 0.37) % 3, cd: 1 + ((spec.x * 0.61) % 1.5), st: '', stT: 0, ground: false, hw, hh, spawned: !!spawned, wave: spawned === 'wave' ? 1 : 0 }
}

// Опора впереди у ног (край платформы, обрыв).
function floorAhead(C, f) { const x = f.x + f.face * (f.hw + 0.12), r = Math.floor(f.y + 0.05), t = C.tAt(Math.floor(x), r); return t === 1 || t === 2 || t === 3 || t === 7 || t === 4 }
function dropSafe(C, f) { const c = Math.floor(f.x + f.face * (f.hw + 0.3)); for (let r = Math.floor(f.y + 0.05); r < Math.min(C.lv.h, f.y + 5); r++) { const q = C.tAt(c, r); if (q === 6) return false; if (q === 1 || q === 2 || q === 3 || q === 7) return true } return false }
function sees(C, f, H) {
  const r = Math.floor(f.y - f.hh * 0.7)
  for (let c = Math.min(Math.floor(f.x), Math.floor(H.x)) + 1; c < Math.max(Math.floor(f.x), Math.floor(H.x)); c++) if (C.solid(c, r)) return false
  return true
}
function shoot(C, f, H, speed, aim) {
  const y = f.y - f.hh * 0.72, x = f.x + f.face * (f.hw + 0.1)
  let vx = f.face * speed, vy = 0
  if (aim) { const dx = H.x - x, dy = H.y - 0.8 - y, d = Math.hypot(dx, dy) || 1; vx = (dx / d) * speed; vy = (dy / d) * speed }
  C.S.bullets.push({ x, y, vx, vy, dmg: 1, life: 2.4, foe: true })
  C.emit({ type: 'enemyShot', x, y, k: f.k })
}

export function kill(C, f, by) {
  f.alive = false; f.dead = 0; f.hp = 0
  C.S.kills++; C.S.score += C.score.kill
  C.emit({ type: 'kill', x: f.x, y: f.y - f.hh / 2, k: f.k, by, kind: f.kind })
}

export function foesStep(C, h) {
  const S = C.S, lv = C.lv, H = S.hero, gun = C.mode === 'gun', spd = SPEED[C.T.world.difficulty]
  for (let i = 0; i < lv.foes.length; i++) if (!S.foes[i] && Math.abs(lv.foes[i].x - H.x) < 18) S.foes[i] = makeFoe(C, lv.foes[i])
  for (const f of S.foes) {
    if (!f) continue
    if (!f.alive) { f.dead += h; continue }
    if (!f.spawned && Math.abs(f.x - H.x) > 26) continue
    f.t += h
    if (f.hurtT > 0) f.hurtT -= h
    const T = C.T.enemies[f.k] || C.T.enemies[0], sp = T.speed * spd, dx = H.x - f.x, dy = H.y - f.y
    const fly = f.kind === 'flyer'
    if (fly) {
      if (gun) { f.hx += clamp(dx - Math.sign(dx || 1) * 2.5, -1, 1) * 1.6 * sp * h; f.face = dx < 0 ? -1 : 1 }
      const ox = f.x, oy = f.y
      f.x = f.hx + Math.sin(f.t * 0.8 * sp) * (gun ? 0.8 : 2.2)
      f.y = f.hy + Math.sin(f.t * 1.9) * 0.5
      if (!gun) f.face = f.x >= ox ? 1 : -1
      f.vx = (f.x - ox) / h; f.vy = (f.y - oy) / h
      if (gun) { f.cd -= h; if (f.cd <= 0 && Math.abs(dx) < 9) { f.cd = 2.6; shoot(C, f, H, 6.5, true) } }
    } else {
      if (f.kind === 'walker' || f.kind === 'spiky') {
        if (gun && f.kind === 'walker') f.face = dx < 0 ? -1 : 1
        f.vx = f.face * (f.kind === 'spiky' ? 1.25 : gun ? 2.3 : 1.6) * sp
      } else if (f.kind === 'hopper') {
        if (f.ground) { f.vx = 0; f.cd -= h; if (f.cd <= 0) { if (Math.abs(dx) < 8) f.face = dx < 0 ? -1 : 1; f.vx = f.face * 3 * sp; f.vy = -12.5; f.ground = false; f.cd = 1.3; C.emit({ type: 'hop', x: f.x, y: f.y }) } }
      } else if (f.kind === 'shooter') {
        if (Math.abs(dx) < 12) f.face = dx < 0 ? -1 : 1
        // Бой со стрельбой: подходит на выстрел, а из-за укрытия выходит к герою.
        f.vx = gun && Math.abs(dx) < 16 && (Math.abs(dx) > 7 || (Math.abs(dx) > 1.5 && !sees(C, f, H))) ? f.face * 1.8 * sp : 0
        f.cd -= h
        if (f.cd <= 0 && Math.abs(dx) < 11 && Math.abs(dy) < 3 && H.dead <= 0 && sees(C, f, H)) { f.cd = gun ? 1.8 : 2.6; shoot(C, f, H, gun ? 9 : 7, false) }
      } else if (f.kind === 'charger') {
        if (!f.st) { f.vx = f.face * 1.2 * sp; if (Math.abs(dx) < 6 && Math.abs(dy) < 1.5 && H.dead <= 0) { f.st = 'wind'; f.stT = 0.45; f.face = dx < 0 ? -1 : 1; f.vx = 0; C.emit({ type: 'charge', x: f.x, y: f.y }) } }
        else if (f.st === 'wind') { f.vx = 0; if ((f.stT -= h) <= 0) { f.st = 'go'; f.stT = 1.3 } }
        else if (f.st === 'go') { f.vx = f.face * 7.5 * sp; if ((f.stT -= h) <= 0) { f.st = 'stun'; f.stT = gun ? 1.1 : 0.7 } }
        else if (f.st === 'stun') { f.vx = 0; if ((f.stT -= h) <= 0) f.st = '' }
      }
      // Тяжесть, шаг, разворот у стены и края.
      f.vy = Math.min(20, f.vy + 48 * h)
      // Бой со стрельбой: к герою спрыгивают с уступа, если внизу земля, а не пропасть.
      if (f.ground && f.vx && !floorAhead(C, f) && f.kind !== 'hopper' && !(gun && Math.sign(dx) === f.face && dropSafe(C, f))) { if (f.st === 'go') { f.st = 'stun'; f.stT = 0.7 } ; f.vx = 0; if (!gun || f.kind !== 'walker') f.face = -f.face }
      const wall = C.moveX(f, f.vx * h, f.hw, f.hh)
      if (wall !== null) {
        // Бой со стрельбой: на героя идут через ящики и уступы прыжком.
        if (gun && f.kind !== 'hopper' && Math.sign(dx) === f.face) { if (f.ground) { f.vy = -13; f.ground = false } }
        else if (f.st === 'go') { f.st = 'stun'; f.stT = 0.7 } else if (f.kind !== 'hopper' && !(gun && f.kind === 'walker')) f.face = -f.face
      }
      const st = C.moveY(f, f.vy * h, f.hw, f.hh)
      if (st.land) { f.vy = 0; f.ground = true; if (f.kind === 'hopper') f.vx = 0 }
      else { f.ground = C.support(f, f.hw); if (f.ground) f.vy = 0 }
      if (st.bump) f.vy = 0
      if (f.y > lv.h + 2) { f.alive = false; f.dead = 9; continue }
    }
    contact(C, f)
  }
  // Убитые давно: из бойцов волн убираем (статические остаются местом в списке).
  if (S.foes.length > lv.foes.length + 24) S.foes = S.foes.filter((f, i) => i < lv.foes.length || f.alive || f.dead < 2)
}

function contact(C, f) {
  const S = C.S, H = S.hero
  if (H.dead > 0 || !f.alive) return
  const b = C.heroBox()
  if (!(b.x1 > f.x - f.hw && b.x0 < f.x + f.hw && b.y1 > f.y - f.hh && b.y0 < f.y)) return
  if (H.dashT > 0) return
  if (f.kind !== 'spiky' && H.vy > 0 && H.prevY <= f.y - f.hh + 0.4) {
    const dmg = C.mode === 'gun' ? 90 : 9
    f.hp -= dmg
    H.vy = -(H.held ? C.HERO.stompHi : C.HERO.stomp); H.sprung = true; H.ground = false; H.on = -1; H.air = 0; H.dashed = false
    C.emit({ type: 'stomp', x: f.x, y: f.y - f.hh, k: f.k })
    if (f.hp <= 0) kill(C, f, 'stomp')
    return
  }
  C.hurt(f.x, 'foe')
}

// Удар, выстрел или взрыв по ящику box: враги и босс. multi: всех в ящике. true, если попало.
export function foeHit(C, box, by, dmg, multi) {
  const S = C.S
  let hit = false
  for (const f of S.foes) {
    if (!f || !f.alive || f.hurtT > 0 && by === 'attack') continue
    if (!(box.x1 > f.x - f.hw && box.x0 < f.x + f.hw && box.y1 > f.y - f.hh && box.y0 < f.y)) continue
    f.hp -= dmg; f.hurtT = by === 'attack' ? 0.25 : 0.05
    if (by !== 'blast') f.x += Math.sign(f.x - (box.x0 + box.x1) / 2 || 1) * 0.08
    C.emit({ type: 'hit', x: f.x, y: f.y - f.hh / 2, k: f.k, by, dmg })
    if (f.hp <= 0) kill(C, f, by)
    hit = true
    if (!multi) return true
  }
  const B = S.boss
  if (B && B.alive && box.x1 > B.x - B.hw && box.x0 < B.x + B.hw && box.y1 > B.y - B.hh && box.y0 < B.y) {
    if (C.mode === 'gun') bossDamage(C, by === 'attack' ? 60 : dmg, by)
    else if (by === 'attack' || by === 'blast') bossDamage(C, 1, by)
    hit = true
  }
  return hit
}

// ---------- арены ----------
export function startArena(C) {
  const S = C.S, H = S.hero, lv = C.lv
  if (S.arena >= 0 || H.dead > 0) return
  lv.arenas.forEach((a, i) => {
    if (S.arena >= 0 || S.done[i] || H.x < a.x0 + 1.5 || H.x > a.x1 - 1) return
    S.arena = i
    S.lock = { l: a.x0 - 1, r: a.x1 + 1 }
    if (a.kind === 'boss') { S.boss = makeBoss(C, a, i); C.emit({ type: 'bossStart', x: S.boss.x, y: S.boss.y, name: C.T.boss ? C.T.boss.name : '' }) }
    else { S.wave = { a: i, w: 0, t: 0, g: 0, rest: 0, idle: 0, loops: 0 }; C.emit({ type: 'waveStart', n: 1, x0: a.x0, x1: a.x1 }) }
  })
}

function makeBoss(C, a, i) {
  const Bt = C.T.boss || { hp: 1, size: 1, moves: ['charge', 'jump'], look: { body: 'beast' } }, k = Bt.size || 1
  const hp = C.mode === 'gun' ? Math.round(900 * Bt.hp * (1 + 0.2 * C.lv.index)) : Math.max(3, Math.round(6 * Bt.hp))
  const lb = C.lv.boss || { x: a.x1 - 3, y: a.gy }
  return { x: lb.x, y: lb.y, vx: 0, vy: 0, face: -1, hp, max: hp, move: 'idle', mt: 1.4, mi: 0, shots: 0, hurtT: 0, ground: true, hw: 0.95 * k, hh: 2.3 * k, alive: true, a: i, x0: a.x0, x1: a.x1, gy: a.gy, rain: [] }
}

function bossDamage(C, dmg, by) {
  const S = C.S, B = S.boss
  if (!B || !B.alive) return
  if (B.hurtT > 0 && C.mode !== 'gun') return
  if (C.mode === 'gun' && B.hurtT > 0 && by !== 'shot' && by !== 'blast') return
  B.hp = Math.max(0, B.hp - dmg)
  B.hurtT = C.mode === 'gun' ? 0.05 : 0.7
  C.emit({ type: 'bossHit', x: B.x, y: B.y - B.hh * 0.6, hp: B.hp, max: B.max, by, dmg })
  if (B.hp <= 0) {
    B.alive = false; S.bossDown = true; S.score += C.score.boss
    S.foes.forEach((f) => { if (f && f.spawned && f.alive) { f.alive = false; f.dead = 0 } })
    S.bullets = S.bullets.filter((b) => !b.foe)
    S.done[B.a] = 1; S.lock = null; S.arena = -1
    C.emit({ type: 'bossDown', x: B.x, y: B.y - B.hh / 2 })
    S.winT = 1.6
  }
}

export function spawnFoe(C, k, x, y, how) {
  const S = C.S
  if (S.foes.filter((f) => f && f.spawned && f.alive).length >= 9) return null
  const f = makeFoe(C, { k, x, y, dir: x > S.hero.x ? -1 : 1 }, how || true)
  S.foes.push(f)
  C.emit({ type: 'spawn', x, y: y - f.hh / 2, k })
  return f
}

const NEXT = { charge: 'charge-wind', jump: 'jump', shoot: 'shoot', summon: 'summon', rain: 'rain', fly: 'fly-up' }
export function bossStep(C, h) {
  const S = C.S, B = S.boss, H = S.hero, gun = C.mode === 'gun', T = C.T
  if (!B || !B.alive) return
  if (B.hurtT > 0) B.hurtT -= h
  const dx = H.x - B.x, moves = (T.boss && T.boss.moves) || ['charge']
  let grav = true
  const idle = (t) => { B.move = 'idle'; B.mt = t }
  switch (B.move) {
    case 'idle':
      B.face = dx < 0 ? -1 : 1; B.vx = Math.abs(dx) > 3 ? B.face * 1.5 : 0
      if ((B.mt -= h) <= 0) { const m = moves[B.mi++ % moves.length]; B.move = NEXT[m] || 'charge-wind'; B.mt = 0.6; B.shots = 0; C.emit({ type: 'bossMove', move: m, x: B.x, y: B.y }) ; if (m === 'jump') { B.vy = -17; B.vx = clamp(dx / 1.05, -8, 8); B.ground = false } }
      break
    case 'charge-wind': B.vx = 0; B.face = dx < 0 ? -1 : 1; if ((B.mt -= h) <= 0) { B.move = 'charge'; B.mt = 3 } break
    case 'charge': B.vx = B.face * 9; if ((B.mt -= h) <= 0 || (B.face < 0 ? B.x - B.hw <= B.x0 + 0.1 : B.x + B.hw >= B.x1 + 0.9)) { B.move = 'stun'; B.mt = 1.5; B.vx = 0; C.emit({ type: 'bossStun', x: B.x, y: B.y }) } break
    case 'stun': B.vx = 0; if ((B.mt -= h) <= 0) idle(1) ; break
    case 'jump': if (B.ground && B.vy >= 0 && B.mt < 0.45) { quake(C); B.move = 'stun'; B.mt = 0.7; B.vx = 0 } B.mt -= h; break
    case 'shoot':
      B.vx = 0; B.face = dx < 0 ? -1 : 1; B.mt -= h
      if (B.mt <= 0 && B.shots < 3) {
        B.shots++; B.mt = 0.45
        const y = B.y - B.hh * 0.6, x = B.x + B.face * B.hw, a0 = Math.atan2(H.y - 0.8 - y, H.x - x)
        for (const da of [-0.22, 0, 0.22]) S.bullets.push({ x, y, vx: Math.cos(a0 + da) * (gun ? 10 : 7.5), vy: Math.sin(a0 + da) * (gun ? 10 : 7.5), dmg: 1, life: 2.6, foe: true })
        C.emit({ type: 'enemyShot', x, y, boss: true })
      } else if (B.shots >= 3 && B.mt <= 0) idle(1.2)
      break
    case 'summon': {
      const kinds = T.enemies.map((f, k) => k).filter((k) => T.enemies[k].kind !== 'flyer' && T.enemies[k].kind !== 'shooter')
      const k = kinds.length ? kinds[0] : 0
      for (const x of [B.x0 + 1.5, B.x1 - 0.5]) spawnFoe(C, k, x, B.gy - 0.01)
      C.emit({ type: 'summon', x: B.x, y: B.y })
      idle(1.6)
      break
    }
    case 'rain':
      if (!B.rain.length) { const n = gun ? 7 : 5; for (let i = 0; i < n; i++) B.rain.push(B.x0 + 1.5 + ((i + C.rnd() * 0.8) * (B.x1 - B.x0 - 2)) / n); B.mt = 0.8; C.emit({ type: 'rainWarn', xs: B.rain.slice(), y: B.gy }) }
      B.vx = 0
      if ((B.mt -= h) <= 0) { for (const x of B.rain) S.bullets.push({ x, y: B.gy - 9, vx: 0, vy: 9, dmg: 1, life: 2, foe: true, drop: true }); B.rain = []; idle(1.5) }
      break
    case 'fly-up': grav = false; B.vx = 0; B.vy = -6; if (B.y <= B.gy - 4.6) { B.move = 'fly'; B.mt = 1.5; B.vy = 0 } break
    case 'fly': grav = false; B.vy = 0; B.face = dx < 0 ? -1 : 1; B.vx = clamp(dx * 3, -4.5, 4.5); if ((B.mt -= h) <= 0) { B.move = 'dive'; B.vx = 0; B.vy = 4 } break
    case 'dive': B.vx = 0; B.vy = Math.max(B.vy, 20); if (B.ground) { quake(C); B.move = 'stun'; B.mt = 1.1 } break
  }
  if (grav) B.vy = Math.min(24, B.vy + 48 * h)
  C.moveX(B, B.vx * h, B.hw, B.hh)
  B.x = clamp(B.x, B.x0 + B.hw, B.x1 + 1 - B.hw)
  const st = C.moveY(B, B.vy * h, B.hw, B.hh)
  if (st.land) { B.vy = 0; B.ground = true } else if (B.vy !== 0) B.ground = false
  if (st.bump) B.vy = 0
  // Касание: сверху прыжком больно боссу, иначе герою.
  if (H.dead > 0) return
  const b = C.heroBox()
  if (b.x1 > B.x - B.hw && b.x0 < B.x + B.hw && b.y1 > B.y - B.hh && b.y0 < B.y && H.dashT <= 0) {
    if (H.vy > 0 && H.prevY <= B.y - B.hh + 0.45) {
      H.vy = -C.HERO.stompHi; H.sprung = true; H.ground = false; H.on = -1; H.air = 0; H.dashed = false
      bossDamage(C, gun ? 90 : 1, 'stomp')
      C.emit({ type: 'stomp', x: B.x, y: B.y - B.hh, boss: true })
    } else C.hurt(B.x, 'boss')
  }
}
function quake(C) {
  const S = C.S, B = S.boss, H = S.hero
  C.emit({ type: 'quake', x: B.x, y: B.y })
  if (H.ground && Math.abs(H.x - B.x) < 4.5) C.hurt(B.x, 'quake')
}

// ---------- волны ----------
export function waveStep(C, h) {
  const S = C.S, wv = S.wave, lv = C.lv, A = lv.arenas[wv.a], W = A.waves[wv.w]
  if (!W) { S.wave = null; return }
  if (wv.rest > 0) { if ((wv.rest -= h) <= 0) { wv.t = 0; wv.g = 0; wv.idle = 0; C.emit({ type: 'wave', n: wv.w + 1 + wv.loops * A.waves.length }) } return }
  wv.t += h
  // Свои бойцы этой арены (сбежавшие из прошлой не держат новую).
  const count = () => S.foes.filter((f) => f && f.wave && f.alive && f.arena === wv.a).length
  let alive = count()
  wv.idle = alive ? 0 : wv.idle + h
  while (wv.g < W.groups.length && (W.groups[wv.g][0] <= wv.t || wv.idle > 1.2)) {
    const [, k, n, side] = W.groups[wv.g++]
    const f0 = C.T.enemies[k] || C.T.enemies[0]
    for (let j = 0; j < n; j++) {
      const x = side === 'L' ? A.x0 + 0.6 + j * 0.9 : side === 'T' ? A.x0 + 3 + C.rnd() * (A.x1 - A.x0 - 5) : A.x1 + 0.4 - j * 0.9
      const y = f0.kind === 'flyer' ? A.gy - 4.5 - (j % 2) : side === 'T' ? A.gy - 8 : A.gy - 0.01
      const f = spawnFoe(C, k, x, y, 'wave')
      if (f) f.arena = wv.a
    }
    wv.idle = 0
    alive = count()
  }
  if (wv.g >= W.groups.length && !alive && wv.t > 0.5) {
    const lastWave = lv.arenas.map((a, i) => (a.kind === 'wave' ? i : -1)).filter((i) => i >= 0).pop()
    if (wv.w + 1 < A.waves.length) { wv.w++; wv.rest = 1.5 }
    else if (C.T.goal.type === 'kills' && S.kills < lv.need && wv.a === lastWave) { wv.w = 0; wv.loops++; wv.rest = 1.5 }
    else { S.done[wv.a] = 1; S.lock = null; S.wave = null; S.arena = -1; C.emit({ type: 'waveClear' }) }
  }
}

export { FLY_BODY }
