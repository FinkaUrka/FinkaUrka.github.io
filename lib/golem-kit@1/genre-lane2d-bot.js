/*
 * genre-lane2d-bot.js: бот-водитель движка «дорога сверху» (genre-lane2d.js). Жмёт те же кнопки, что игрок (влево,
 * вправо, газ, тормоз, нитро, угон): сервер проверяет им игру, тесты гоняют его на node без браузера.
 *
 * Каждый кадр оценивает полосы: время до столкновения с тем, что впереди (трафик, встречка, полиция, блоки, масло),
 * можно ли туда проехать сейчас (соседние полосы рядом свободны), подборы (бензин, когда мало, ремонт, когда побит),
 * встречка только когда пусто. Держит полосу с запасом (не дёргается), тормозит, когда деться некуда, жмёт нитро на
 * чистой дороге или когда полиция рядом, в погоне угоняет машину рядом (побит, высокий розыск или цель «угони»).
 *
 *   const brain = makeBrain(T, skill)   brain.decide(sim) -> { left, right, up, down, nitro, steal }   keysToInput(keys, prev)
 */
import { CAR_W } from './genre-lane2d-sim.js'

export function keysToInput(k, prev = {}) {
  return { steer: (k.right ? 1 : 0) - (k.left ? 1 : 0), gas: (k.up ? 1 : 0) - (k.down ? 1 : 0), nitro: !!k.nitro && !prev.nitro, steal: !!k.steal && !prev.steal }
}

export function makeBrain(T, skill = 1) {
  let lane = -1, hold = 0, think = 0, last = { left: false, right: false, up: false, down: false, nitro: false, steal: false }
  let rnd = 12345
  const R = () => { rnd = (rnd * 1103515245 + 12345) >>> 0; return rnd / 4294967296 }
  // Что занимает полосу l: машины, полиция, блоки и масло (скорость 0).
  function things(S) {
    const out = []
    for (const c of S.cars) out.push({ x: c.x, y: c.y, len: c.len, w: CAR_W, v: c.state === 'drive' ? c.v : c.v * 0.5, cop: false })
    for (const k of S.cops) out.push({ x: k.x, y: k.y, len: k.state === 'block' ? CAR_W + 0.1 : k.len, w: k.state === 'block' ? k.len : CAR_W, v: k.v, cop: k.state === 'chase' })
    for (const b of S.obst) if (!b.hit) out.push({ x: b.x, y: b.y, len: b.h + 0.1, w: b.w + 0.1, v: 0, cop: false, oil: b.kind === 'oil' })
    return out
  }
  const inLane = (o, l) => Math.abs(o.x - (l + 0.5)) < (o.w + CAR_W) / 2 + 0.06
  // Время до удара на линии x (середина полосы или сама машина) на скорости v (секунды, 9 — чисто).
  function ttcX(list, P, x, v) {
    let t = 9
    for (const o of list) {
      if (Math.abs(o.x - x) >= (o.w + CAR_W) / 2 + 0.06) continue
      const gap = o.y - P.y - (o.len + P.len) / 2
      if (gap < -0.1 - (o.len + P.len) / 2) continue // позади
      if (gap < 0.15) return 0
      const rv = v - o.v
      const tt = rv > 0.1 ? gap / rv : gap < 1.2 ? 1.5 : 9
      if (tt < t) t = tt
    }
    return t
  }
  const ttc = (list, P, l, v) => ttcX(list, P, l + 0.5, v)
  // Свободна ли полоса l рядом с машиной (можно туда сдвинуться прямо сейчас).
  function sideFree(list, P, l) {
    for (const o of list) {
      if (!inLane(o, l)) continue
      const dy = o.y - P.y, need = (o.len + P.len) / 2
      if (dy > -need - (o.cop ? 1.6 : 0.4) - Math.max(0, o.v - P.v) * 0.35 && dy < need + 0.5 + Math.max(0, P.v - o.v) * 0.3) return false
    }
    return true
  }
  function decide(sim) {
    const S = sim.S, P = S.P, T = sim.T, N = sim.N
    const keys = { left: false, right: false, up: false, down: false, nitro: false, steal: false }
    if (S.over) return keys
    // Слабый бот думает реже (тесты skill < 1).
    if (skill < 1 && (think -= 1 / 60) > 0) return last
    think = (1 - skill) * 0.35
    const list = things(S), cur = sim.laneOf(P.x)
    if (lane < 0) lane = cur
    const wantSteal = T.steal && (P.hp < P.max * 0.5 || S.goal.type === 'steal' || (T.police.on && S.heat >= 3 && S.cops.some((k) => k.state === 'chase' && P.y - k.y < 6)))
    const lowFuel = P.fuel != null && T.pickups.includes('fuel') && P.fuel < 45
    // Оценка полос.
    let best = lane, bestS = -1e9
    // На встречке и навстречу едут: уходим даже со скрежетом (скрежет дешевле лобового).
    const flee = sim.isOn(cur) && ttc(list, P, cur, P.v) < 2.2
    for (let l = 0; l < N; l++) {
      // Проезд: все полосы между текущей и l свободны рядом.
      let ok = true
      for (let m = Math.min(cur, l); m <= Math.max(cur, l); m++) if (m !== cur && !sideFree(list, P, m) && !(flee && Math.abs(m - cur) === 1 && !sim.isOn(m))) { ok = false; break }
      if (!ok) continue
      const t = ttc(list, P, l, P.v)
      let s = Math.min(t, 6) * 10
      if (t < 1.1) s -= 60
      if (sim.isOn(l)) s -= t > 5 ? (S.goal.type === 'escape' ? 6 : 10) : 45
      s -= Math.abs(l - cur) * 3 + (l === lane ? -6 : 0)
      for (const p of S.picks) {
        if (p.taken || p.lane !== l || p.y < P.y || p.y - P.y > 14) continue
        const w = p.kind === 'fuel' ? (lowFuel ? 30 : 3) : p.kind === 'repair' ? (P.hp < P.max * 0.6 ? 22 : 2) : p.kind === 'nitro' ? 8 : 5
        s += w * (1 - (p.y - P.y) / 16)
      }
      if (s > bestS) { bestS = s; best = l }
    }
    if (best !== lane && (hold <= 0 || bestS > 40 || flee)) { lane = best; hold = 0.5 }
    hold -= 1 / 60
    // Угон: цель в соседней полосе рядом, скорость подгоняем под неё.
    let target = null
    if (wantSteal) {
      for (const c of S.cars) {
        if (c.dir < 0 || (c.state !== 'drive' && c.state !== 'parked')) continue
        const dx = Math.abs(c.x - P.x), dy = c.y - P.y
        if (dx > 1.3 || dx < 0.5 || dy < -1 || dy > 7) continue
        if (!target || dy < target.y - P.y) target = c
      }
    }
    if (target && sim.stealable() === target) keys.steal = true
    // Руль к середине выбранной полосы.
    const tx = lane + 0.5, dx = tx - P.x
    if (dx > 0.07) keys.right = true
    else if (dx < -0.07) keys.left = true
    // Газ и тормоз по тому, что впереди в своей полосе и в той, куда едем.
    const front = Math.min(ttcX(list, P, P.x, P.v), Math.abs(P.x - tx) > 0.3 ? ttc(list, P, lane, P.v) : 9)
    const copBehind = S.cops.some((k) => k.state === 'chase' && P.y - k.y > 0 && P.y - k.y < 5)
    if (front < 1.3) keys.down = true
    else if (target && target.y - P.y < 2.5 && P.v > target.v + 0.8 && !(copBehind && P.v < 6)) keys.down = true
    else if (front > 2.6 || copBehind) keys.up = true
    if (P.nitro > 0 && P.boost <= 0 && !target && ttcX(list, P, P.x, 21) > 3.2 && (copBehind || front > 6 || S.goal.type === 'time' && S.timeLeft < 25)) keys.nitro = true
    if (skill < 1 && R() > skill) { keys.left = last.left; keys.right = last.right }
    last = keys
    return keys
  }
  return { decide, get lane() { return lane } }
}
