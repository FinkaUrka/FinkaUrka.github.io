/*
 * genre-td-waves.js: волны движка «защита башнями». Своих волн темы нет: состав по номеру волны из врагов темы
 * (роли открываются по ходу: быстрые, броня, летающие, лекари, делящиеся), особые волны (налёт, рывок, броня),
 * босс в последней волне и в середине длинной игры, сила растёт с номером. Бесконечный режим: волны дальше
 * по той же формуле. Без three и DOM.
 *
 *   waveOf(T, w)   // w с 1: { groups: [{ id, n, gap, path }], boss, hpK, goldK }
 */
import { ROLES } from './genre-td-data.js'

// С какой доли игры открывается роль.
const OPEN = { normal: 0, fast: 0.08, armored: 0.22, flying: 0.3, healer: 0.4, splitter: 0.5 }
const GAP = { normal: 0.85, fast: 0.5, armored: 1.15, flying: 0.9, healer: 1.3, splitter: 1.1, boss: 1, mini: 0.4 }
// Сила по номеру волны: здоровье и золото за убийство.
// Короткая игра плотнее, длинная мягче к концу: множитель по числу волн темы.
const lenK = (N) => (N <= 20 ? 1 + 0.035 * (20 - N) : Math.pow(20 / N, 0.65))
export const hpK = (w, T) => (1 + 0.34 * (w - 1) + 0.009 * (w - 1) * (w - 1)) * lenK(T.waves) * T.balance.hp
export const goldK = (w, T) => (1 + 0.025 * (w - 1)) * T.balance.gold
export const clearBonus = (w) => 12 + 3 * w

export function waveOf(T, w) {
  const N = T.waves
  const byRole = (r) => T.enemies.filter((e) => e.role === r)
  const pick = (r, k) => { const l = byRole(r); return l.length ? l[k % l.length] : null }
  if (T.waveList && w <= T.waveList.length) {
    const groups = T.waveList[w - 1].map((g, i) => { const e = T.enemies.find((x) => x.id === g.id); return { id: g.id, n: g.n, gap: GAP[e.role] || 0.9, path: i } })
    return { groups, boss: groups.some((g) => T.enemies.find((x) => x.id === g.id).role === 'boss'), hpK: hpK(w, T), goldK: goldK(w, T) }
  }
  const f = Math.min(1, (w - 1) / Math.max(1, N - 1))
  const open = Object.keys(OPEN).filter((r) => f >= OPEN[r] && byRole(r).length)
  if (!open.length) open.push('normal')
  const count = Math.round((5 + w * 1.25 + Math.max(0, w - N) * 0.6) * T.balance.count)
  const groups = []
  const add = (role, n, k = 0) => { const e = pick(role, w + k); if (e && n > 0) groups.push({ id: e.id, n, gap: GAP[role], path: groups.length }) }
  const last = !T.endless && w === N, mid = !T.endless && N >= 14 && w === Math.round(N / 2)
  const bossW = last || mid || (T.endless && w % 10 === 0)
  // Особые волны: каждая пятая — одной ролью (налёт летающих, рывок быстрых, броня).
  const special = !bossW && w > 3 && w % 5 === 4 ? open.filter((r) => r !== 'normal' && r !== 'healer') : []
  if (special.length) {
    const r = special[Math.floor(w / 5) % special.length]
    add(r, Math.round(count * (r === 'armored' ? 0.6 : r === 'fast' ? 1.2 : 0.8)))
  } else {
    const extra = open.filter((r) => r !== 'normal')
    const main = Math.max(3, Math.round(count * (extra.length ? 0.55 : 1)))
    add('normal', main)
    // Две другие роли по очереди номера волны.
    const take = extra.length ? [extra[w % extra.length], extra[(w + 2) % extra.length]] : []
    const rest = count - main
    ;[...new Set(take)].forEach((r, i, arr) => add(r, Math.max(1, Math.round(rest / arr.length * (r === 'armored' || r === 'healer' ? 0.6 : 1))), i))
  }
  if (bossW) { add('boss', 1); groups[groups.length - 1].delay = 3 }
  return { groups, boss: bossW, hpK: hpK(w, T) * (mid ? 0.85 : 1), goldK: goldK(w, T) }
}

// Порядок появления волны: группы вперемешку по времени, [{ t, id, path }].
export function spawnPlan(wave, paths) {
  const out = []
  let t0 = 0
  wave.groups.forEach((g, gi) => {
    const start = g.delay != null ? t0 + g.delay : gi * 1.6
    for (let i = 0; i < g.n; i++) out.push({ t: start + i * g.gap, id: g.id, path: (g.path + i) % paths })
    t0 = Math.max(t0, start + g.n * g.gap)
  })
  return out.sort((a, b) => a.t - b.t)
}

// Короткая строка состава для предпросмотра: [{ id, role, n }].
export function preview(T, wave) {
  const m = new Map()
  for (const g of wave.groups) { const e = T.enemies.find((x) => x.id === g.id); const k = e.id; m.set(k, { id: k, role: e.role, name: e.name, n: (m.get(k) ? m.get(k).n : 0) + g.n }) }
  return [...m.values()]
}
export const roleOf = (role) => ROLES[role] || ROLES.normal
