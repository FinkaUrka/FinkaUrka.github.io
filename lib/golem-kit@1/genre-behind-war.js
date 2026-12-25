/*
 * genre-behind-war.js: оружие в гонке движка genre-behind.js (тема weapons, genre-behind-war-theme.js). Без DOM и
 * three: тот же код в браузере и в тестах на node. Игру ведёт genre-behind-race.js, здесь только бой.
 *
 *   const war = createWar(T, track, emit)        // T.weapons: { kinds, names, rivals }
 *   war.reset(S, rnd, on)   новый заезд; on = false (сетевой заезд): оружия нет, S.war = null
 *   war.tick(h, inp)        шаг после хода машин: подбор ящиков, огонь (inp.fire: нажато в этом кадре), снаряды, мины
 *   war.dodge(c, lane)      полоса соперника с объездом мин
 *   war.block(c)            щит держит удар (таран погони): true, щит снят
 *   war.give(kind)          выдать игроку оружие (свой код, game.act.give)
 *   war.snap(pl)            часть снимка для бота: оружие, заряды, щит, ящики, мины, ракета на хвосте
 *
 * Ящики с оружием стоят рядами поперёк полотна (crateRows: те же места считает бот). Машина без оружия берёт
 * ящик и получает вид по обстановке: лидеру некого догонять, ему мина или щит; последнему ракета или пулемёт.
 * Попадание не убивает: машина теряет скорость, секунду без газа и крутится на месте (spin, его рисует вид);
 * после попадания короткая неуязвимость, чтобы не били подряд. Пулемёт: занос с третьей пули очереди. Щит держит
 * один удар. Ракета идёт вдоль трассы и доворачивает на цель впереди; мина взводится через секунду и срабатывает
 * под любой машиной, и под своей. Снаряды сбивают препятствия на полотне. У погони (goal escape) оружие только
 * у игрока: мина и ракета задерживают погоню дольше.
 */
import { WEAPONS } from './genre-behind-war-theme.js'

export const WAR = {
  ammo: { rocket: 2, mine: 2, gun: 3, shield: 1 },
  crateBack: 7,
  rocket: { speed: 24, min: 44, turn: 2.8, life: 3.2, lock: 75, direct: 22, r: 1.7 },
  gun: { speed: 70, life: 0.55, r: 1.5, shots: 4, gap: 0.08, cone: 0.24, lock: 42 },
  mine: { arm: 1, life: 25, r: 1.9, blast: 2.8, max: 8, back: 2.8 },
  shield: { time: 6 },
  hit: { slow: 0.4, stun: 1, chaser: 2.6, spin: 0.9, immune: 2.2, light: 0.84, gunHits: 3, skid: 3.5, score: 50, recover: 1.4 },
}
// Соперники по сложности: с какой долей пускают оружие в ход и за сколько метров видят мину.
const AGGR = { easy: 0.35, normal: 0.6, hard: 0.9 }
const SEE = { easy: 14, normal: 26, hard: 36 }
// Передышка: столько секунд после заноса игрока соперники не целят в него ракетой и пулемётом.
const CALM = { easy: 12, normal: 8, hard: 4 }
// По игроку соперник стреляет реже, чем по другому сопернику: доля выстрелов, что всё же идут в игрока.
const AT_PLAYER = { easy: 0.3, normal: 0.5, hard: 0.85 }
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const r2 = (v) => Math.round(v * 100) / 100

// Ряды ящиков: поровну по кругу, не у старта, не на трамплине и не на ряду бонусов; три ящика поперёк.
export function crateRows(track) {
  const L = track.L, n = clamp(Math.round(L / 110), 3, 6), side = Math.min(3.4, track.half * 0.55), out = []
  const gap = (a, b) => { let d = Math.abs(a - b) % L; return d > L / 2 ? L - d : d }
  const free = (s) => s > 30 && s < L - 16 && !track.ramps.some((q) => s > q.s0 - 12 && s < q.s1 + 30) && !track.items.some((it) => gap(it.s, s) < 12) && !track.pads.some((p) => gap(p.s, s) < 8)
  for (let i = 0; i < n; i++) {
    const s0 = Math.round((L * (i + 0.5)) / n)
    let s = -1
    for (let k = 0; k <= 44 && s < 0; k += 4) for (const d of [k, -k]) if (s < 0 && free(s0 + d)) s = s0 + d
    if (s < 0) continue
    const q = track.at(s)
    for (const k of [-1, 0, 1]) out.push({ s, off: k * side, x: q.x + q.rx * k * side, y: q.y, z: q.z + q.rz * k * side })
  }
  return out
}

export function createWar(T, track, emit) {
  const W = T.weapons, L = track.L, half = track.half, kinds = W.kinds.filter((k) => WEAPONS.includes(k))
  const rows = crateRows(track)
  const obst = track.obstacles.map((o) => { const q = track.at(o.s); return { x: q.x + q.rx * o.off, y: q.y, z: q.z + q.rz * o.off, r: o.r } })
  let S = null, rnd = Math.random, st = null
  const ds = (from, to) => { let d = (to - from) % L; if (d > L / 2) d -= L; else if (d < -L / 2) d += L; return d }
  const armed = (c) => c.role === 'player' || (c.role === 'rival' && W.rivals)
  // По кому стреляют: игрок по соперникам и погоне, соперник по игроку и другим соперникам. Попутный поток не цель.
  const foe = (c, o) => o !== c && !o.finished && (c.role === 'player' ? o.role === 'rival' || o.role === 'chaser' : o.role === 'player' || o.role === 'rival')

  function reset(state, random, on) {
    S = state; rnd = random
    st = S.war = on ? { crates: rows.map(() => 0), shots: [], mines: [], id: 0, hits: 0, taken: 0, calm: 0 } : null
    for (const c of S.cars) Object.assign(c, { wp: '', ammo: 0, shield: 0, spin: 0, immune: 0, fireCd: 0, burst: 0, burstT: 0, gunHits: 0, gunT: 0, aiT: 0, holdT: 0, aim: null })
  }

  // Ближайшая цель впереди по трассе не дальше max (и не ближе min); cone: ещё и в створе носа (пулемёт).
  function lock(c, max, min = 0, cone = 0) {
    let best = null, bd = max
    for (const o of S.cars) {
      if (!foe(c, o)) continue
      const d = o.p - c.p
      if (d <= min || d >= bd) continue
      if (cone && Math.abs(wrapA(Math.atan2(-(o.x - c.x), -(o.z - c.z)) - c.yaw)) > cone) continue
      best = o; bd = d
    }
    return best
  }
  // Ракета, что идёт на машину: расстояние до ближайшей или 0.
  function threat(c) {
    let m = 0
    for (const o of st.shots) if (o.kind === 'rocket' && o.target === c) { const d = Math.hypot(o.x - c.x, o.z - c.z); if (!m || d < m) m = d }
    return m
  }

  // ---------- ящики и выдача ----------
  function pick(c) {
    const ahead = S.cars.some((o) => foe(c, o) && o.p > c.p), behind = S.cars.some((o) => foe(c, o) && o.p < c.p)
    let pool = kinds.filter((k) => (k === 'rocket' || k === 'gun' ? ahead : k === 'mine' ? behind : true))
    if (!pool.length) pool = kinds
    return pool[Math.min(pool.length - 1, Math.floor(rnd() * pool.length))]
  }
  function arm(c, kind, at, i, extra) {
    c.wp = kind; c.ammo = WAR.ammo[kind]; c.holdT = 0; c.aiT = 0.8 + rnd() * 2
    emit({ type: 'warPickup', c, kind, at, i, extra: !!extra })
  }
  function grab(c) {
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i]
      if (st.crates[i] > S.t || Math.abs(c.x - r.x) > 2.2 || Math.abs(c.z - r.z) > 2.2 || Math.abs(c.y - r.y) > 2.2) continue
      st.crates[i] = S.t + WAR.crateBack
      arm(c, pick(c), [r.x, r.y, r.z], i)
      return
    }
  }

  // ---------- огонь ----------
  function fire(c) {
    if (!c.wp || c.fireCd > 0 || c.spin > 0) return false
    const kind = c.wp
    c.fireCd = 0.35
    // Соперник стреляет в ту цель, которую выбрал (aiFire): иначе новая ближайшая цель обошла бы передышку игрока.
    if (kind === 'rocket') shot(c, 'rocket', c.role === 'player' ? lock(c, WAR.rocket.lock) : c.aim)
    else if (kind === 'gun') { c.burst = WAR.gun.shots; c.burstT = 0; c.fireCd = WAR.gun.shots * WAR.gun.gap + 0.3 }
    else if (kind === 'mine') drop(c)
    else if (kind === 'shield') { c.shield = WAR.shield.time; emit({ type: 'warShield', c, on: true }) }
    emit({ type: 'warFire', c, kind })
    if (--c.ammo <= 0) { c.wp = ''; c.ammo = 0 }
    return true
  }
  function shot(c, kind, target) {
    const R = WAR[kind]
    let yaw = c.yaw
    // Пулемёт доводит ствол на цель в створе носа (с упреждением по её скорости); пули летят прямо.
    if (kind === 'gun' && target) { const t = Math.hypot(target.x - c.x, target.z - c.z) / R.speed; yaw = Math.atan2(-(target.x + target.vx * t - c.x), -(target.z + target.vz * t - c.z)) }
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), v = Math.max(0, c.speed) + R.speed
    const o = { id: ++st.id, kind, owner: c, x: c.x + fx * 2.3, y: c.y + 0.8, z: c.z + fz * 2.3, yaw, v: kind === 'rocket' ? Math.max(R.min, v) : v, t: R.life, s: c.s, target: kind === 'rocket' ? target : null }
    st.shots.push(o)
    emit({ type: 'warShot', c, kind, id: o.id, at: [o.x, o.y, o.z], dir: [fx, 0, fz] })
  }
  function drop(c) {
    const M = WAR.mine, n = track.near(c.x + Math.sin(c.yaw) * M.back, c.z + Math.cos(c.yaw) * M.back, c.s)
    const q = track.at(n.s), off = clamp(n.off, -half + 0.8, half - 0.8)
    const m = { id: ++st.id, owner: c, s: n.s, off, x: q.x + q.rx * off, y: q.y, z: q.z + q.rz * off, t: 0 }
    if (st.mines.length >= M.max) st.mines.shift()
    st.mines.push(m)
    emit({ type: 'warDrop', c, id: m.id, at: [m.x, m.y, m.z] })
  }

  // ---------- попадание ----------
  function damage(c, by, kind, at) {
    const H = WAR.hit
    if (c.immune > 0 || c.finished) return false
    if (c.shield > 0) { c.shield = 0; c.immune = 0.5; emit({ type: 'warBlock', c, by, kind, at }); return false }
    if (kind === 'gun') {
      c.gunHits++; c.gunT = 1.6
      if (c.gunHits < H.gunHits) { c.speed *= H.light; c.vx *= H.light; c.vz *= H.light; emit({ type: 'warHit', c, by, kind, at, light: true }); return true }
      c.gunHits = 0
    }
    // Занос: скорость падает, машину сносит вбок, секунду без газа; вид крутит её на месте.
    const q = track.at(c.s), side = (rnd() < 0.5 ? -1 : 1) * H.skid
    c.speed *= H.slow; c.vx = c.vx * H.slow + q.rx * side; c.vz = c.vz * H.slow + q.rz * side
    c.stun = Math.max(c.stun, c.role === 'chaser' ? H.chaser : H.stun); c.spin = H.spin; c.immune = H.immune
    c.boostT = 0; c.drift = false; c.burst = 0
    // Очки за соперника и погоню; попутная машина под ракетой очков не даёт.
    if (by && by.role === 'player' && (c.role === 'rival' || c.role === 'chaser')) { S.score += H.score; st.hits++ }
    if (c.role === 'player') { st.taken++; st.calm = S.t + (CALM[T.level] || CALM.normal) }
    emit({ type: 'warHit', c, by, kind, at })
    return true
  }
  const block = (c) => { if (!st || !(c.shield > 0)) return false; c.shield = 0; emit({ type: 'warBlock', c, by: null, kind: 'ram', at: [c.x, c.y + 0.8, c.z] }); return true }

  // ---------- снаряды и мины ----------
  function shots(h) {
    for (let i = st.shots.length - 1; i >= 0; i--) {
      const o = st.shots[i], R = WAR[o.kind], rocket = o.kind === 'rocket'
      const n = track.near(o.x, o.z, o.s)
      o.s = n.s
      if (rocket) {
        // Далеко от цели ракета идёт вдоль трассы на её полосу, вблизи прямо в цель; цель позади: дальше по трассе.
        const t = o.target, gap = t && !t.finished ? ds(o.s, t.s) : -99
        if (gap < -4) o.target = null
        let tx, tz
        if (o.target && gap < R.direct) { tx = t.x; tz = t.z } else { const q = track.at(o.s + 9), off = clamp(o.target ? t.off : n.off, -half + 1, half - 1); tx = q.x + q.rx * off; tz = q.z + q.rz * off }
        o.yaw = wrapA(o.yaw + clamp(wrapA(Math.atan2(-(tx - o.x), -(tz - o.z)) - o.yaw), -R.turn * h, R.turn * h))
        o.y = track.heightAt(o.s) + 0.8
      }
      const fx = -Math.sin(o.yaw), fz = -Math.cos(o.yaw)
      o.x += fx * o.v * h; o.z += fz * o.v * h; o.t -= h
      const at = [o.x, o.y, o.z]
      let hit = null
      for (const c of S.cars) if (c !== o.owner && !c.finished && Math.abs(c.y + 0.8 - o.y) < 1.8 && (c.x - o.x) ** 2 + (c.z - o.z) ** 2 < R.r * R.r) { hit = c; break }
      if (hit) { st.shots.splice(i, 1); if (rocket) emit({ type: 'warBoom', kind: 'rocket', at, id: o.id }); damage(hit, o.owner, o.kind, at); continue }
      let gone = o.t <= 0 ? 'fizzle' : Math.abs(n.off) > track.wall - 0.4 ? 'wall' : ''
      for (let k = 0; k < obst.length && !gone; k++) {
        const b = obst[k]
        if (S.obst[k] > S.t || (b.x - o.x) ** 2 + (b.z - o.z) ** 2 > (b.r + 0.9) ** 2 || Math.abs(b.y + 0.8 - o.y) > 1.6) continue
        S.obst[k] = S.t + 12; gone = 'obstacle'
      }
      if (!gone) continue
      st.shots.splice(i, 1)
      if (rocket || gone === 'obstacle') emit({ type: 'warBoom', kind: gone === 'fizzle' ? 'fizzle' : rocket ? 'rocket' : 'obstacle', at, id: o.id })
    }
  }
  function mines(h) {
    const M = WAR.mine
    for (let i = st.mines.length - 1; i >= 0; i--) {
      const m = st.mines[i]
      m.t += h
      if (m.t > M.life) { st.mines.splice(i, 1); continue }
      if (m.t < M.arm) continue
      // Финишировавшая машина (катится после финиша) мину не подрывает.
      if (!S.cars.some((c) => !c.finished && Math.abs(c.y - m.y) < 1.2 && (c.x - m.x) ** 2 + (c.z - m.z) ** 2 < M.r * M.r)) continue
      st.mines.splice(i, 1)
      const at = [m.x, m.y + 0.3, m.z]
      emit({ type: 'warBoom', kind: 'mine', at, id: m.id })
      for (const c of S.cars) if (Math.abs(c.y - m.y) < 1.5 && (c.x - m.x) ** 2 + (c.z - m.z) ** 2 < M.blast * M.blast) damage(c, m.owner, 'mine', at)
    }
  }

  // ---------- соперники ----------
  // Соперник думает три раза в секунду: пускает оружие, когда оно к месту (и не всегда: доля по сложности).
  function aiFire(c, h) {
    if ((c.aiT -= h) > 0) return false
    c.aiT = 0.3 + rnd() * 0.15
    const k = c.wp
    const free = (t) => !!t && (t.role !== 'player' || (S.t >= st.calm && rnd() < (AT_PLAYER[T.level] || AT_PLAYER.normal)))
    let fit = false
    // Цель запоминается (c.aim): ракета и очередь идут в неё, а не в того, кто окажется ближе в миг выстрела.
    if (k === 'rocket') fit = free(c.aim = lock(c, 55, 7))
    else if (k === 'gun') fit = free(c.aim = lock(c, 30, 4, WAR.gun.cone))
    // Мину кладут перед тем, кто позади в 14-40 м: она успеет взвестись, а он успеет её увидеть.
    else if (k === 'mine') fit = c.holdT > 9 || S.cars.some((o) => foe(c, o) && c.p - o.p > 14 && c.p - o.p < 40)
    else if (k === 'shield') { const d = threat(c); fit = (d > 0 && d < 30) || c.holdT > 12 }
    return fit && rnd() < (AGGR[T.level] || AGGR.normal)
  }
  function dodge(c, lane) {
    if (!st || !st.mines.length) return lane
    const see = SEE[T.level] || SEE.normal, lim = half - 1.2
    for (const m of st.mines) {
      const d = ds(c.s, m.s)
      if (d < -1 || d > see || Math.abs(lane - m.off) > 2.6) continue
      const sg = c.off >= m.off ? 1 : -1
      lane = Math.abs(m.off + sg * 3) <= lim ? m.off + sg * 3 : m.off - sg * 3
    }
    return clamp(lane, -lim, lim)
  }

  function tick(h, inp) {
    if (!st) return
    const race = S.phase === 'race'
    for (const c of S.cars) {
      // Занос кончился: игроку рывок (ускорение), чтобы одно попадание не решало гонку.
      if (c.spin > 0 && (c.spin -= h) <= 0) { c.spin = 0; if (c.role === 'player' && race && !c.finished) { c.stun = 0; c.boostT = Math.max(c.boostT, WAR.hit.recover); emit({ type: 'boost', c, by: 'recover' }) } }
      if (c.immune > 0) c.immune -= h
      if (c.fireCd > 0) c.fireCd -= h
      if (c.shield > 0 && (c.shield -= h) <= 0) { c.shield = 0; emit({ type: 'warShield', c, on: false }) }
      if (c.gunT > 0 && (c.gunT -= h) <= 0) c.gunHits = 0
      if (!race || c.finished || !armed(c)) continue
      if (c.burst > 0 && (c.burstT -= h) <= 0) { c.burst--; c.burstT = WAR.gun.gap; shot(c, 'gun', c.role === 'player' ? lock(c, WAR.gun.lock, 0, WAR.gun.cone) : c.aim && !c.aim.finished ? c.aim : null) }
      if (!c.wp) { if (c.burst <= 0) grab(c); continue }
      c.holdT += h
      if (c.role === 'player' ? inp && inp.fire : aiFire(c, h)) fire(c)
    }
    shots(h)
    mines(h)
  }

  function give(kind) {
    if (!st || S.over || !WEAPONS.includes(kind)) return false
    const c = S.cars[0]
    arm(c, kind, [c.x, c.y + 1, c.z], -1, true)
    return true
  }
  function snap(pl) {
    if (!st) return undefined
    return {
      wp: pl.wp, ammo: pl.ammo, shield: r2(Math.max(0, pl.shield)), spin: pl.spin > 0, hits: st.hits, taken: st.taken, threat: r2(threat(pl)),
      crates: rows.map((r, i) => (st.crates[i] > S.t ? 0 : 1)), mines: st.mines.map((m) => [r2(m.s), r2(m.off)]), shots: st.shots.length,
    }
  }
  return { rows, reset, tick, dodge, block, give, snap, fire, damage, get on() { return !!st } }
}
