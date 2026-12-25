/*
 * genre-rpg-guns.js: стрельба движка genre-rpg.js (theme.combat: 'shoot' или 'both') без DOM: оружие темы, патроны,
 * перезарядка, прицел, пули героя. Бой (genre-rpg-sim.js) зовёт отсюда три вещи: tick(dt) каждый шаг (паузы и
 * перезарядка), fire(inp) когда герой может стрелять, fly(dt) полёт пуль.
 *
 * Оружие: pistol одиночные (один выстрел на нажатие; под удержанием стика телефона сам стреляет в своём темпе),
 * rifle очередь, пока держишь, shotgun разлёт дробью. Один выстрел: одно событие shoot (у дробовика одно на весь
 * заряд дроби) и один звук: запись «очереди» в файле звука одиночному оружию не играет целиком (audio-voices.js).
 * Патроны: обойма и запас; у пистолета и у первого оружия темы запас без конца (-1), чтобы герой не остался без оружия. Пусто: перезарядка
 * сама; запаса нет: переход на оружие с патронами. Прицел: направление из ввода (правый стик, мышь) или сам к
 * ближнему видимому врагу, в первую очередь в секторе взгляда. Пули упираются в стены и ящики.
 */
import { solid, los } from './genre-rpg-world.js'

// dmg: доля урона героя на пулю; gap: пауза между выстрелами, с; mag: обойма; reserve: запас (Infinity: без конца).
export const GUNS = {
  pistol: { dmg: 1.35, gap: 0.3, mag: 10, reload: 0.9, speed: 15, spread: 0.02, pellets: 1, range: 10, auto: false, reserve: Infinity, knock: 0.5 },
  rifle: { dmg: 0.8, gap: 0.11, mag: 30, reload: 1.3, speed: 17, spread: 0.06, pellets: 1, range: 11, auto: true, reserve: 90, knock: 0.25 },
  shotgun: { dmg: 0.62, gap: 0.7, mag: 5, reload: 1.5, speed: 14, spread: 0.26, pellets: 6, range: 6, auto: false, reserve: 20, knock: 0.9 },
}
export const GUN_TYPES = Object.keys(GUNS)
const TAU = Math.PI * 2
const diff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d }

// Оружие героя в сохранении: { cur, list: [{ k, mag, reserve }] }; битое и чужое отбрасывается.
export function cleanArsenal(raw, defs) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.list)) return null
  const list = []
  for (const it of raw.list) {
    const k = it && typeof it === 'object' ? it.k | 0 : -1
    if (k < 0 || k >= defs.length || list.some((q) => q.k === k)) continue
    const g = GUNS[defs[k].type]
    list.push({ k, mag: Math.max(0, Math.min(g.mag, it.mag | 0)), reserve: k === 0 || g.reserve === Infinity ? -1 : Math.max(0, Math.min(g.reserve * 3, it.reserve | 0)) })
  }
  return list.length ? { cur: Math.max(0, Math.min(list.length - 1, raw.cur | 0)), list } : null
}

// c: { S, H, W, rpg, rnd, emit, damageFoe, stats(), crate(c) }
export function makeGuns(T, c) {
  const defs = T.weapons || [], on = T.combat !== 'melee' && defs.length > 0, { S, H, W, rpg, rnd, emit } = c
  // Первое оружие темы с запасом без конца, каким бы оно ни было: герой не останется без патронов.
  const fresh = (k) => { const g = GUNS[defs[k].type]; return { k, mag: g.mag, reserve: k === 0 || g.reserve === Infinity ? -1 : g.reserve } }
  if (on) rpg.guns = cleanArsenal(rpg.guns, defs) || { cur: 0, list: [fresh(0)] }
  const A = on ? rpg.guns : { cur: 0, list: [] }
  let cd = 0, rel = 0
  S.bullets = []
  S.aimed = false
  const cur = () => A.list[A.cur], defOf = (it) => defs[it.k], gunOf = (it) => GUNS[defs[it.k].type]
  function reload() { const it = cur(), g = gunOf(it); if (rel > 0 || it.mag >= g.mag || it.reserve === 0) return false; rel = g.reload; emit('reload', { gun: defOf(it).type, t: g.reload, x: H.x, y: H.y }); return true }
  function swapTo(i, auto) { if (i === A.cur || !A.list[i]) return; A.cur = i; rel = 0; cd = Math.max(cd, 0.2); const it = cur(); emit('swap', { gun: defOf(it).type, name: defOf(it).name, auto: !!auto }) }
  // Ближний видимый враг в досягаемости: сначала те, что в секторе взгляда.
  function target(range) {
    let best = null, bs = 1e9
    for (const f of S.foes) {
      if (!f.alive) continue
      const dx = f.x - H.x, dy = f.y - H.y, d = Math.hypot(dx, dy)
      if (d - f.r > range || !los(W, H.x, H.y, f.x, f.y, S.gateOpen)) continue
      const off = Math.abs(diff(Math.atan2(dy, dx), H.face)), sc = d + (off > 1.3 ? 4 : off * 0.6) + (f.awake ? 0 : 3)
      if (sc < bs) { bs = sc; best = f }
    }
    return best
  }
  function tick(dt) {
    if (!on) return
    cd -= dt
    if (rel > 0 && (rel -= dt) <= 0) { const it = cur(), g = gunOf(it), need = g.mag - it.mag, take = it.reserve < 0 ? need : Math.min(need, it.reserve); it.mag += take; if (it.reserve > 0) it.reserve -= take; emit('reloaded', { gun: defOf(it).type, mag: it.mag }) }
  }
  // Выстрел по вводу: { fire (держат), shoot (нажали), stick (держат стик прицела), aimX, aimY, reload, swap }.
  // Возвращает true, пока герой стреляет (смотрит в сторону прицела, идёт медленнее).
  function fire(inp) {
    if (!on) return false
    if (inp.swap && A.list.length > 1) swapTo((A.cur + 1) % A.list.length)
    if (inp.reload) reload()
    const it = cur(), def = defOf(it), g = GUNS[def.type]
    const want = g.auto ? !!inp.fire : !!inp.shoot || (!!inp.fire && !!inp.stick)
    const manual = Math.hypot(+inp.aimX || 0, +inp.aimY || 0) > 0.3
    let ang = H.face, tg = null
    if (manual) ang = Math.atan2(inp.aimY, inp.aimX)
    else if (inp.fire || inp.shoot) { tg = target(g.range); if (tg) ang = Math.atan2(tg.y - H.y, tg.x - H.x) }
    S.aimed = manual || !!tg
    if (!inp.fire && !inp.shoot) return false
    H.face = ang
    if (!want || rel > 0 || cd > 0) return true
    if (it.mag <= 0) {
      if (it.reserve !== 0) reload()
      else { cd = 0.35; emit('empty', { gun: def.type }); const j = A.list.findIndex((q) => q.mag > 0 || q.reserve !== 0); if (j >= 0) swapTo(j, true) }
      return true
    }
    it.mag--; cd = g.gap
    const st = c.stats()
    for (let p = 0; p < g.pellets; p++) {
      const a = ang + (rnd() - 0.5) * 2 * g.spread, crit = rnd() * 100 < st.crit
      S.bullets.push({ id: S.nextId++, x: H.x + Math.cos(ang) * 0.4, y: H.y + Math.sin(ang) * 0.4, vx: Math.cos(a) * g.speed, vy: Math.sin(a) * g.speed, dmg: Math.max(1, Math.round(st.dmg * g.dmg * (crit ? 2 : 1) * (0.92 + rnd() * 0.16))), crit, life: g.range / g.speed, gun: def.type, knock: g.knock })
    }
    emit('shoot', { gun: def.type, name: def.name, x: H.x, y: H.y, ang, n: g.pellets, auto: g.auto, mag: it.mag })
    if (it.mag <= 0 && it.reserve !== 0) reload()
    return true
  }
  // Полёт пуль героя: стена и ящик останавливают, враг получает урон (пуля в нём гаснет).
  function fly(dt) {
    for (let i = S.bullets.length - 1; i >= 0; i--) {
      const b = S.bullets[i]
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt
      if (b.life <= 0 || solid(W, Math.floor(b.x), Math.floor(b.y), S.gateOpen)) { S.bullets.splice(i, 1); emit('impact', { x: b.x, y: b.y, wall: b.life > 0 }); continue }
      let hit = false
      for (const f of S.foes) { if (!f.alive || Math.hypot(f.x - b.x, f.y - b.y) > f.r + 0.14) continue; c.damageFoe(f, b.dmg, { crit: b.crit, ang: Math.atan2(b.vy, b.vx), knock: b.knock, by: 'shot' }); hit = true; break }
      if (!hit) for (const k of S.crates) { if (!k.alive || Math.hypot(k.x - b.x, k.y - b.y) > 0.42) continue; c.crate(k); hit = true; break }
      if (hit) S.bullets.splice(i, 1)
    }
  }
  // Патроны: по обойме каждому оружию с конечным запасом. Оружие темы: новое в руки, уже есть: его патроны.
  const finite = () => A.list.filter((q) => q.reserve >= 0)
  function addAmmo(k) {
    let n = 0
    for (const it of k == null ? finite() : A.list.filter((q) => q.k === k && q.reserve >= 0)) { const g = gunOf(it), add = Math.min(g.mag, g.reserve * 3 - it.reserve); if (add > 0) { it.reserve += add; n += add } }
    return n
  }
  function give(k) {
    if (!on || !defs[k]) return null
    if (A.list.some((q) => q.k === k)) { addAmmo(k); return { got: false, name: defs[k].name, gun: defs[k].type } }
    A.list.push(fresh(k)); swapTo(A.list.length - 1, true)
    return { got: true, name: defs[k].name, gun: defs[k].type }
  }
  const info = () => { if (!on) return null; const it = cur(), g = gunOf(it); return { type: defOf(it).type, name: defOf(it).name, mag: it.mag, size: g.mag, reserve: it.reserve, reloading: rel > 0 ? Math.round((rel / g.reload) * 100) / 100 : 0, owned: A.list.length } }
  return { on, tick, fire, fly, reload, addAmmo, give, info, target, has: (k) => A.list.some((q) => q.k === k), needAmmo: () => finite().some((q) => q.reserve < gunOf(q).reserve * 3), missing: () => defs.map((d, k) => k).filter((k) => !A.list.some((q) => q.k === k)) }
}
