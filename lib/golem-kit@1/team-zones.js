/*
 * team-zones.js: захват точек в командном бою (две команды 0 и 1), общий для боя на технике (genre-behind,
 * mode: 'battle') и шутера (genre-fps). Без DOM и three, без случайности: один и тот же ход боя даёт тот же захват.
 *
 * Круг: { id, x, z, r, owner: 0|1|-1, time, label, flips }. time — секунды, за которые круг берёт один обычный боец
 * (вес 1) в одиночку. flips: true — точка переходит из рук в руки сколько угодно раз; false — база: берёт только
 * чужая сторона (у ничьей любая), один раз, после чего круг закрыт, а победу по событию taken решает игра.
 *
 * Стороны в круге взвешиваются, а не считаются: вес бойца задаёт игра (лёгкий 0.8, средний 1, тяжёлый 1.3; без
 * weight — 1). Перевес = вес берущих − вес другой стороны в круге, не больше maxStack.
 *   - берущие тяжелее: очки растут на 100 / time × перевес в секунду;
 *   - веса равны: захват стоит (contested);
 *   - другая сторона тяжелее, а берущие ещё в круге: очки уходят назад с той же скоростью; у нуля ничья точка
 *     свободна для более тяжёлой стороны, а своя у хозяина остаётся спорной;
 *   - в круге только другая сторона: захват сразу в ноль;
 *   - круг пуст: очки стоят;
 *   - hit(id): попадание по берущему срезает долю hitReset от набранного (0 — выключено, 1 — сброс в ноль).
 * Очки принадлежат стороне, а не бойцу: выход из круга не сбрасывает их. Заработанное бойцом (свой захват и сбитый
 * чужой) копится в credit(id) для итоговой таблицы.
 *
 *   const cap = makeCapture([{ id: 'a', x: 0, z: 0, r: 12, owner: -1, time: 30, label: 'A', flips: true }])
 *   const ev = cap.step(dt, units)   // units: [{ id, team, x, z, alive, weight }] → [{ type, zone, team, ... }]
 *   cap.hit(unitId); cap.held(0); cap.snap(); cap.closed('a', 0); cap.credit(unitId)
 *
 * События: start (сторона начала брать), progress (каждые progressStep очков), taken { zone, team, from, by },
 * reset (захват сбит в ноль, by — кто сбил), contested (захват встал: веса равны или берущих меньше в своём круге).
 */

export const CAPTURE_FULL = 100
// Вес бойца по классу (игра может дать свой: weight у бойца главнее).
export const CAPTURE_WEIGHT = { light: 0.8, medium: 1, heavy: 1.3 }
const EPS = 1e-6

export const weightOfClass = (cls) => CAPTURE_WEIGHT[cls] ?? 1
const weightOf = (u) => (Number.isFinite(u.weight) && u.weight > 0 ? u.weight : 1)
const within = (zone, u) => (u.x - zone.x) ** 2 + (u.z - zone.z) ** 2 < zone.r * zone.r

export function makeCapture(zones, opts = {}) {
  const maxStack = opts.maxStack ?? 3
  const hitReset = Math.max(0, Math.min(1, opts.hitReset ?? 0))
  const progressStep = opts.progressStep ?? 10
  // Свои копии кругов: входной список игры не трогаем.
  const Z = (zones || []).map((z) => ({
    id: z.id, x: +z.x || 0, z: +z.z || 0, r: z.r > 0 ? z.r : 10,
    owner: z.owner === 0 || z.owner === 1 ? z.owner : -1,
    time: z.time > 0 ? z.time : 30, label: z.label ?? String(z.id), flips: z.flips !== false,
    points: 0, pushed: 0, capturing: null, contested: false, done: false, mark: 0,
    capIds: [], inIds: [[], []],
  }))
  const byId = new Map(Z.map((z) => [z.id, z]))
  const credit = new Map()
  const addCredit = (ids, pts) => {
    if (!ids.length || pts <= 0) return
    const share = pts / ids.length
    for (const id of ids) credit.set(id, (credit.get(id) || 0) + share)
  }

  // Кто начинает брать круг, который никто не берёт: у своего круга — чужие, если они в нём; у ничьего — тяжелее.
  function challenger(z, w) {
    if (z.owner !== -1) return w[1 - z.owner] > EPS ? 1 - z.owner : null
    if (w[0] > w[1] + EPS) return 0
    if (w[1] > w[0] + EPS) return 1
    return null
  }

  // Захват сбит в ноль; total — сколько очков сбила другая сторона (для события и сообщения в игре).
  function knockDown(z, ev, by, team, total) {
    z.points = 0; z.pushed = 0; z.capturing = null; z.mark = 0; z.contested = false
    if (total > EPS) ev.push({ type: 'reset', zone: z.id, team, by, points: total })
  }

  function stepZone(z, dt, units, ev) {
    const w = [0, 0], ids = [[], []]
    for (const u of units) {
      if (!u || !u.alive || (u.team !== 0 && u.team !== 1) || !within(z, u)) continue
      w[u.team] += weightOf(u); ids[u.team].push(u.id)
    }
    z.inIds = ids
    const wasContested = z.contested
    z.contested = false
    if (z.capturing === null) {
      const side = challenger(z, w)
      // Никто не берёт: равные веса обеих сторон показываем спорным кругом, без события.
      if (side === null) { z.capIds = []; z.contested = w[0] > EPS && w[1] > EPS; return }
      z.capturing = side; z.mark = 0
      ev.push({ type: 'start', zone: z.id, team: side })
    }
    const side = z.capturing, other = 1 - side
    z.capIds = ids[side]
    const lead = w[side] - w[other]
    const rate = (CAPTURE_FULL / z.time) * Math.min(Math.abs(lead), maxStack)
    if (lead > EPS) {
      const add = Math.min(CAPTURE_FULL - z.points, rate * dt)
      z.points += add; z.pushed = 0
      addCredit(ids[side], add)
    } else if (w[side] > EPS && lead < -EPS) {
      // Другая сторона тяжелее: захват уходит назад, сбитое — заслуга тех, кто сбивал.
      const lost = Math.min(z.points, rate * dt)
      z.points -= lost; z.pushed += lost
      addCredit(ids[other], lost)
      if (z.points <= EPS) {
        // Ничья точка свободна для более тяжёлой стороны; своя у хозяина: лёгкий чужой ещё стоит, круг спорный.
        if (z.owner === -1) knockDown(z, ev, ids[other], other, z.pushed)
        else {
          if (z.pushed > EPS) ev.push({ type: 'reset', zone: z.id, team: other, by: ids[other], points: z.pushed })
          z.points = 0; z.pushed = 0; z.mark = 0; z.contested = true
        }
      }
    } else if (w[side] > EPS) {
      z.contested = true
    } else if (w[other] > EPS) {
      // Берущих не осталось, в круге только другая сторона: захват сразу в ноль.
      addCredit(ids[other], z.points)
      knockDown(z, ev, ids[other], other, z.points + z.pushed)
      return
    }
    if (z.contested && !wasContested) ev.push({ type: 'contested', zone: z.id, team: side })
    const mark = Math.floor(z.points / progressStep)
    if (mark !== z.mark && z.points < CAPTURE_FULL) {
      z.mark = mark
      ev.push({ type: 'progress', zone: z.id, team: side, p: z.points / CAPTURE_FULL })
    }
    if (z.points >= CAPTURE_FULL - EPS) {
      const from = z.owner
      ev.push({ type: 'taken', zone: z.id, team: side, from, by: ids[side].slice() })
      z.owner = side; z.points = 0; z.pushed = 0; z.capturing = null; z.mark = 0; z.contested = false
      if (!z.flips) { z.done = true; z.points = CAPTURE_FULL }
    }
  }

  return {
    zones: Z,
    step(dt, units) {
      const ev = []
      const list = units || []
      for (const z of Z) if (!z.done) stepZone(z, Math.max(0, dt), list, ev)
      return ev
    },
    // Попадание по бойцу: если он берёт круг, захват теряет долю hitReset. Возвращает срезанные очки.
    hit(unitId) {
      if (hitReset <= 0) return 0
      let cut = 0
      for (const z of Z) {
        if (z.done || z.capturing === null || !z.capIds.includes(unitId)) continue
        const lost = z.points * hitReset
        z.points -= lost; cut += lost
        z.mark = Math.floor(z.points / progressStep)
      }
      return cut
    },
    held(team) { let n = 0; for (const z of Z) if (z.owner === team) n++; return n },
    owner(id) { const z = byId.get(id); return z ? z.owner : -1 },
    // Закрыт ли круг для возвращения стороны team: в нём враг, или чужой захват перевалил за половину.
    closed(id, team) {
      const z = byId.get(id)
      if (!z) return true
      if (z.inIds[1 - team] && z.inIds[1 - team].length) return true
      return z.capturing === 1 - team && z.points > CAPTURE_FULL / 2
    },
    // Сеть, новый хозяин: круги с того же места по snap() прежнего (чей круг, сколько взято, кто берёт).
    restore(list) {
      for (const q of Array.isArray(list) ? list : []) {
        const z = q && byId.get(q.id)
        if (!z) continue
        if (q.owner === 0 || q.owner === 1 || q.owner === -1) z.owner = q.owner
        z.done = !!q.done
        z.points = z.done ? CAPTURE_FULL : Math.max(0, Math.min(CAPTURE_FULL, (+q.progress || 0) * CAPTURE_FULL))
        z.capturing = q.capturing === 0 || q.capturing === 1 ? q.capturing : null
        z.contested = !!q.contested
      }
    },
    credit(unitId) { return Math.round(credit.get(unitId) || 0) },
    // Для экрана: простые данные, без ссылок на внутреннее состояние.
    snap() {
      return Z.map((z) => ({
        id: z.id, label: z.label, x: z.x, z: z.z, r: z.r, owner: z.owner, flips: z.flips, done: z.done,
        progress: z.done ? 1 : z.points / CAPTURE_FULL, capturing: z.capturing, contested: z.contested,
      }))
    },
  }
}
