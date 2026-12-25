/*
 * genre-rpg-bot.js: бот-проходчик движка genre-rpg.js. Видит только снимок игры (sim.snapshot, оно же
 * Golem.test.state) и решает, куда идти и когда жать удар, перекат, зелье и сумку.
 *   const bot = makeBot(skill); const d = bot.decide(state, dt)  -> { mx, my, attack, roll, potion, equip, fire }
 * Одна политика в браузере (Golem.test.autoplay в genre-rpg.js жмёт ею клавиши) и в тестах на node.
 * Идёт к цели этапа по точке пути (state.goal.go: её же стрелкой видит игрок), по дороге бьёт проснувшихся врагов
 * серией, выходит из круга удара громилы и вожака, уходит вбок с линии тарана и от снарядов, перекатом от близкого
 * удара, пьёт зелье ниже 40% здоровья, подбирает добычу рядом, надевает вещь лучше надетой (equip). Упёрся: шаг вбок.
 * Стрельба (state.combat shoot или both): держит огонь, пока враг в прицеле (state.aim, прицел ведёт игра), ближе двух
 * с половиной клеток отходит от врага, не переставая стрелять; в both с пустым оружием и вплотную бьёт рукой.
 * skill 1 «уверенный»: сразу и с перекатами; 0.5 «средний»: задержка 250 мс, без перекатов.
 * Направление бота в мире; клавиши экрана даёт keysOf(d, angle) с углом камеры (genre-iso.js).
 */
import { worldToStick } from './genre-iso.js'

const TAU = Math.PI * 2

export function makeBot(skill = 1) {
  const lagN = skill >= 1 ? 0 : 5, queue = []
  let lastX = 0, lastY = 0, stuck = 0, sideT = 0, sideA = 0, skipDrops = 0, tick = 0, flip = 1, loot = null, progKey = '', progD = 0, progT = 0
  const ban = []
  function decide(now, dt = 0.05) {
    tick++
    queue.push(now)
    const s = queue.length > lagN ? queue.shift() : queue[0]
    const out = { mx: 0, my: 0, attack: false, roll: false, potion: false, equip: false, fire: false }
    const H = now && now.hero
    if (!s || !H || H.st === 'dead' || now.over) return out
    out.equip = !!now.better
    out.potion = H.hp < H.max * 0.4 && H.potions > 0
    const dist = (o) => Math.hypot(o.x - H.x, o.y - H.y)
    const awake = s.foes.filter((f) => f.awake)
    let near = null, nd = 1e9
    for (const f of awake) { const d = dist(f) - f.r; if (d < nd) { nd = d; near = f } }

    // ---------- опасности: куда уйти и срочно ли ----------
    let ax = 0, ay = 0, urgent = false
    // Круг удара: пока времени хватает выйти шагом с запасом, бьём дальше; потом уходим, в конце перекатом.
    for (const z of s.zones) {
      const d = dist(z)
      if (d > z.r + 0.35) continue
      const walk = Math.max(0, z.r + 0.3 - d) / 4 + (skill >= 1 ? 0.3 : 0.55)
      if (z.t > walk) continue
      const a = d > 0.05 ? Math.atan2(H.y - z.y, H.x - z.x) : sideA
      ax += Math.cos(a) * 2; ay += Math.sin(a) * 2
      if (z.t < 0.3 && d < z.r) urgent = true
    }
    for (const f of awake) {
      if (f.st !== 'aim' && f.st !== 'charge') continue
      const d = dist(f), a = Math.atan2(H.y - f.y, H.x - f.x), off = Math.abs(wrap(a - f.face))
      if (d > 7 || off > 0.5) continue
      const side = wrap(a - f.face) >= 0 ? 1 : -1, p = f.face + (Math.PI / 2) * side
      ax += Math.cos(p) * 1.5; ay += Math.sin(p) * 1.5
      if (f.st === 'charge' && d < 3.2) urgent = true
    }
    for (const b of s.shots) {
      const rx = H.x - b.x, ry = H.y - b.y, sp = Math.hypot(b.vx, b.vy) || 1, along = (rx * b.vx + ry * b.vy) / sp
      if (along < 0 || along > sp * 0.9) continue
      const cross = (rx * b.vy - ry * b.vx) / sp
      if (Math.abs(cross) > 0.6) continue
      const k = cross >= 0 ? 1 : -1
      ax += (b.vy / sp) * k * 1.2; ay += (-b.vx / sp) * k * 1.2
      if (along < sp * 0.22) urgent = true
    }
    // Замах ближнего рядом: перед самым ударом уйти (уверенный бот перекатом).
    for (const f of awake) {
      if (f.st !== 'wind' || f.role === 'shooter' || f.wind > 0.24) continue
      const d = dist(f) - f.r
      if (d > (f.role === 'tank' ? 1.5 : f.role === 'boss' ? 2.1 : 1.1) + 0.3) continue
      const a = Math.atan2(H.y - f.y, H.x - f.x)
      ax += Math.cos(a); ay += Math.sin(a); urgent = true
    }

    // ---------- удар и стрельба ----------
    const gun = now.gun, armed = !!gun && now.combat !== 'melee' && (gun.mag > 0 || gun.reserve !== 0), shoot = now.combat === 'shoot' || (now.combat === 'both' && armed && !(near && nd < 1.2))
    const inReach = !shoot && near && nd < 1.15
    if (inReach && !(urgent && skill >= 1)) out.attack = true
    if (shoot && now.aim) out.fire = true

    // ---------- куда идти ----------
    let tx = null, ty = null, hold = false
    if (shoot && now.aim && near && nd < 2.6) { const a = Math.atan2(H.y - near.y, H.x - near.x) + (flip > 0 ? 0.5 : -0.5); tx = H.x + Math.cos(a) * 2; ty = H.y + Math.sin(a) * 2 }
    else if (shoot && now.aim && near && nd < 6.5) hold = true
    else if (near && nd < 7 && !inReach) { tx = near.x; ty = near.y }
    loot = null
    if (tx === null && skipDrops <= 0) {
      let bd = 4.5
      for (const d of s.drops) { if (d.can === false || (d.kind === 'potion' && H.potions >= 5)) continue; if (ban.some((b) => Math.hypot(b.x - d.x, b.y - d.y) < 0.4)) continue; const v = dist(d); if (v < bd && (!near || nd > 3)) { bd = v; tx = d.x; ty = d.y; loot = d } }
    }
    if (tx === null && !hold && s.goal) { tx = s.goal.go.x; ty = s.goal.go.y }
    if (ax || ay) { out.mx = ax; out.my = ay; if (urgent && skill >= 1 && H.rollCd <= 0) out.roll = true }
    else if (tx !== null && !inReach && !hold) {
      // Ход в 8 сторон: пока цель в стороне по обеим осям, идём наискось, потом прямо (иначе малый сдвиг теряется).
      const dx = tx - H.x, dy = ty - H.y, d = Math.hypot(dx, dy)
      if (d > 0.12) { if (Math.abs(dx) > 0.15 && Math.abs(dy) > 0.15) { out.mx = Math.sign(dx) * 0.71; out.my = Math.sign(dy) * 0.71 } else if (Math.abs(dx) >= Math.abs(dy)) out.mx = Math.sign(dx); else out.my = Math.sign(dy) }
    }

    // ---------- упёрся: шаг вбок, добычу за стеной пропускаем ----------
    const moved = Math.hypot(H.x - lastX, H.y - lastY)
    lastX = H.x; lastY = H.y
    skipDrops -= dt
    if ((out.mx || out.my) && !out.attack && moved < 0.01 && H.st !== 'attack') stuck += dt; else stuck = Math.max(0, stuck - dt * 2)
    // Топчется у стены (у угла герой сдвигается и «идёт», а к добыче не ближе): нет хода к цели дольше секунды.
    if (loot && !out.attack && !(ax || ay)) { const key = Math.round(loot.x * 2) + ':' + Math.round(loot.y * 2), dn = dist(loot); if (key !== progKey || dn < progD - 0.15) { progKey = key; progD = dn; progT = 0 } else if ((progT += dt) > 1.1) { stuck = 1; progT = 0 } } else progT = 0
    // Добыча, до которой не дойти (за стеной): больше к ней не ходим.
    if (stuck > 0.35 && loot) { ban.push({ x: loot.x, y: loot.y }); if (ban.length > 12) ban.shift() }
    if (stuck > 0.35) { stuck = 0; sideT = 0.35; flip = -flip; sideA = Math.atan2(out.my, out.mx) + flip * (Math.PI / 2); skipDrops = 2.5 }
    if (sideT > 0) { sideT -= dt; out.mx = Math.cos(sideA); out.my = Math.sin(sideA) }
    return out
  }
  return { decide }
}
const wrap = (a) => { let d = a % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d }

// Клавиши бота из решения: стороны удержанием (8 сторон, порог по оси). angle: поворот камеры (изометрия 45°):
// направление мира переводится в стороны экрана, движок вернёт его в мир тем же углом.
const ST = [0, 0]
export function keysOf(d, angle = 0) {
  const l = Math.hypot(d.mx, d.my)
  if (l < 0.2) return { left: false, right: false, up: false, down: false }
  worldToStick(d.mx, d.my, angle, ST)
  const a = Math.round(Math.atan2(ST[1], ST[0]) / (Math.PI / 4)) * (Math.PI / 4), x = Math.cos(a), y = Math.sin(a)
  return { left: x < -0.3, right: x > 0.3, up: y < -0.3, down: y > 0.3 }
}
