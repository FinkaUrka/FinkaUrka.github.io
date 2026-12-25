/*
 * genre-tanks2d-bot.js: бот игрока движка «танки сверху» (genre-tanks2d.js). Жмёт те же кнопки, что игрок (влево,
 * вправо, вверх, вниз, огонь), без мыши: башню наводит сам движок на врага в секторе впереди корпуса, бот только
 * поворачивает корпус к цели и стреляет, когда башня навелась. Сервер проверяет им игру, тесты гоняют его на node.
 *
 * Как играет: видит врага и готов к выстрелу, значит поворачивается к нему и стреляет; перезаряжается или побит,
 * значит в укрытие (как враги, genre-tanks2d-ai.js); уходит вбок от летящего снаряда; иначе едет к ближнему врагу, к
 * вражескому штабу (штурм) или держится у своего (оборона); побит, значит за ремонтом; кирпич на пути пробивает.
 *
 *   const brain = makeBrain(T, skill, pid)   brain.decide(sim) -> { left, right, up, down, fire }   keysToInput(keys)
 */
import { coverCell, attackCell, follow, friendInLine, nearFree } from './genre-tanks2d-ai.js'
import { hqAim, angDiff } from './genre-tanks2d-sim.js'
import { BRICK } from './genre-tanks2d-map.js'

export function keysToInput(k) {
  let mx = (k.right ? 1 : 0) - (k.left ? 1 : 0), my = (k.down ? 1 : 0) - (k.up ? 1 : 0)
  const l = Math.hypot(mx, my)
  if (l > 1) { mx /= l; my /= l }
  return { mx, my, fire: !!k.fire }
}
const keysOf = (mx, my) => {
  const l = Math.hypot(mx, my), k = { left: false, right: false, up: false, down: false, fire: false }
  if (l < 0.05) return k
  const x = mx / l, y = my / l
  k.right = x > 0.38; k.left = x < -0.38; k.down = y > 0.38; k.up = y < -0.38
  return k
}

export function makeBrain(T, skill = 1, pid = 0) {
  let route = null, next = 0, think = 0, last = keysOf(0, 0), dodge = 0, dodgeDir = [0, 0], calm = 0
  let rnd = 4242 + pid * 77
  const R = () => { rnd = (rnd * 1103515245 + 12345) >>> 0; return rnd / 4294967296 }
  function decide(sim) {
    const S = sim.S, P = sim.players[pid]
    if (!P || !P.alive || S.over) return keysOf(0, 0)
    if (skill < 1 && (think -= 1 / 60) > 0) return last
    think = (1 - skill) * 0.3
    const ctx = { S, M: sim.M, los: sim.los }
    const cell = [Math.floor(P.x), Math.floor(P.y)]
    // Враги: видимые своим, иначе ближний по прямой (бот знает, где они).
    const foes = S.tanks.filter((t) => t.alive && t.team !== P.team)
    let tgt = null, td = 1e9
    // Оборона: враг у своего штаба важнее (он бьёт штаб, человек видит «Штаб под огнём!»).
    const mine = P.team === 0 ? S.hq.me : null
    for (const f of foes) {
      const s = Math.hypot(f.x - P.x, f.y - P.y) + (sim.see(P, f) ? 0 : 4) - (mine && Math.hypot(f.x - mine.x, f.y - mine.y) < 5 ? 5 : 0)
      if (s < td) { td = s; tgt = f }
    }
    if (tgt) td = Math.hypot(tgt.x - P.x, tgt.y - P.y)
    const H = P.team === 0 ? S.hq.foe : null
    const seen = tgt && sim.see(P, tgt) && sim.visible(tgt.x, tgt.y)
    // Оборона: враг долго не идёт к штабу (застрял вдали), значит ехать за ним, а не ждать.
    calm = tgt && S.hq.me && Math.hypot(tgt.x - S.hq.me.x, tgt.y - S.hq.me.y) > 7 ? calm + 1 / 60 : 0
    // Уйти вбок от летящего в нас снаряда.
    if (dodge <= 0) {
      for (const s of S.shells) {
        if (s.team === P.team) continue
        const dx = P.x - s.x, dy = P.y - s.y, sp = Math.hypot(s.vx, s.vy), along = (dx * s.vx + dy * s.vy) / sp, side = (dx * s.vy - dy * s.vx) / sp
        if (along > 0 && along / sp < 0.6 && Math.abs(side) < P.r + 0.2) { const n = side >= 0 ? 1 : -1; dodgeDir = [(s.vy / sp) * n, (-s.vx / sp) * n]; dodge = 0.25; break }
      }
    }
    if (dodge > 0 && skill >= 0.8) { dodge -= 1 / 60; last = keysOf(dodgeDir[0], dodgeDir[1]); return last }
    let k = null
    const ready = P.cd <= 0.15
    if (seen && ready) {
      // Повернуться к цели; башня наведётся сама; огонь, когда навелась.
      const a = Math.atan2(tgt.y - P.y, tgt.x - P.x)
      k = keysOf(Math.cos(a), Math.sin(a))
      if (Math.abs(angDiff(a, P.hull)) < 0.3 && td < 2.2) k = keysOf(0, 0)
      if (P.lock === tgt.id && P.aimed && !friendInLine(S, P, P.tur, td)) k.fire = true
      route = null
    } else if (H && H.hp > 0 && Math.hypot(H.x - P.x, H.y - P.y) < 6 && ready && !seen) {
      // У вражеского штаба: повернуться к нему и стрелять (кирпич вокруг пробьётся по дороге).
      const q = hqAim(H, P.x, P.y), a = Math.atan2(q.y - P.y, q.x - P.x), off = Math.abs(angDiff(a, P.hull))
      k = off < 0.12 ? keysOf(0, 0) : keysOf(Math.cos(a), Math.sin(a))
      if ((P.lock === 'hq' && P.aimed) || (off < 0.15 && Math.abs(angDiff(a, P.tur)) < 0.15)) k.fire = true
      route = null
    } else {
      if ((next -= 1 / 60) <= 0 || !route) {
        next = 0.3
        let goal = null
        const repair = P.hp <= P.max / 2 && S.picks.find((p) => p.kind === 'repair' || p.kind === 'shield')
        if (repair) goal = [Math.floor(repair.x), Math.floor(repair.y)]
        else if (seen && !ready) goal = coverCell(ctx, P, tgt)
        else if (T.mode === 'defend' && S.hq.me && calm < 12 && (!tgt || Math.hypot(tgt.x - S.hq.me.x, tgt.y - S.hq.me.y) > 7)) goal = nearFree(sim.M, S.hq.me.cx + (pid ? 2 : -1), S.hq.me.cy - 2)
        else if (H && H.hp > 0 && (!tgt || td > 5)) goal = attackCell(ctx, P, hqAim(H, P.x, P.y), 7) || nearFree(sim.M, H.cx, H.cy + 3)
        else if (tgt) goal = attackCell(ctx, P, tgt) || [Math.floor(tgt.x), Math.floor(tgt.y)]
        else if (S.picks.length) goal = [Math.floor(S.picks[0].x), Math.floor(S.picks[0].y)]
        route = goal ? sim.path(cell, goal) : null
      }
      const f = follow(ctx, P, route)
      k = keysOf(f.mx, f.my)
      if (f.brick) {
        const a = Math.atan2(f.brick[1] + 0.5 - P.y, f.brick[0] + 0.5 - P.x)
        if (Math.abs(angDiff(a, P.tur)) < 0.12 && !P.lock) k.fire = true
      }
      // По дороге: враг в секторе и башня навелась.
      if (P.lock && P.aimed && P.lock !== 'hq') k.fire = true
      if (P.lock === 'hq' && P.aimed) k.fire = true
    }
    // Кирпич прямо по курсу, а ехать надо: пробить (не у своего штаба).
    if (!k.fire && ready && (k.left || k.right || k.up || k.down)) {
      const bx = Math.floor(P.x + Math.cos(P.hull) * 0.95), by = Math.floor(P.y + Math.sin(P.hull) * 0.95)
      const own = S.hq.me && Math.hypot(bx + 0.5 - S.hq.me.x, by + 0.5 - S.hq.me.y) < 2.6
      if (sim.M.at(bx, by) === BRICK && !own && Math.abs(angDiff(P.tur, P.hull)) < 0.2) k.fire = true
    }
    if (skill < 1 && R() > skill) { k.left = last.left; k.right = last.right }
    last = k
    return k
  }
  return { decide }
}
