/*
 * genre-behind-battle-progress.js: уровень и награды игрока боя на технике (mode: 'battle', тема progress, по
 * умолчанию да). Без DOM и three: тот же код в браузере и в тестах на node. Хранится в Golem.store (ключ
 * battleProgress): опыт, бои, победы, медали по счёту. Счёт ведётся по событиям боя (sim.step).
 *
 *   const P = makeProgress(G.store)
 *   const run = P.battle(sim)     // на старте боя
 *   run.on(e)                     // каждое событие боя
 *   const r = run.finish(won)     // { xp, medals: [id], level, into, need, up, total }
 *   P.line(texts, bare)           // «Уровень 4 · 45 %»; bare: «4 · 45 %» для плитки ангара
 *
 * Опыт за бой: 50 за участие, 100 за подбитого, 40 за помощь, урон / 5, 10 за сломанное укрытие, 150 за победу.
 * Уровень n требует 300 + (n - 1) * 150 опыта, до 30-го.
 * Медали за бой: first (первым подбил врага), ace (4 и больше подбитых), sniper (подбил дальше 100 м),
 * wall (принял урона больше запаса брони и дожил до конца), breaker (4 сломанных укрытия), clean (победа без потерь).
 */
export const MEDALS = ['first', 'ace', 'sniper', 'wall', 'breaker', 'clean']
export const MAX_LEVEL = 30
const KEY = 'battleProgress'

/** Уровень по опыту: { level, into (опыт внутри уровня), need (сколько нужно на этот уровень) }. */
export function levelOf(xp) {
  let lv = 1, left = Math.max(0, Math.floor(+xp || 0)), need = 300
  while (lv < MAX_LEVEL && left >= need) { left -= need; lv++; need = 300 + (lv - 1) * 150 }
  return { level: lv, into: lv === MAX_LEVEL ? need : left, need }
}

const clean = (v) => {
  const o = v && typeof v === 'object' ? v : {}
  const n = (x) => (typeof x === 'number' && isFinite(x) && x >= 0 ? Math.floor(x) : 0)
  const medals = {}
  for (const m of MEDALS) if (o.medals && n(o.medals[m])) medals[m] = n(o.medals[m])
  return { xp: n(o.xp), battles: n(o.battles), wins: n(o.wins), medals }
}

export function makeProgress(store) {
  const get = () => clean(store && typeof store.get === 'function' ? store.get(KEY, null) : null)
  const put = (v) => { if (store && typeof store.set === 'function') store.set(KEY, v) }

  function battle(sim) {
    const st = { kills: 0, assists: 0, dealt: 0, taken: 0, covers: 0, first: false, sniper: false, died: false, anyKill: false }
    const me = () => sim.player
    return {
      on(e) {
        if (!e || e.extra) return
        const p = me()
        switch (e.type) {
          case 'kill':
            if (e.u === p) { st.died = true; break }
            if (e.by === p) {
              st.kills++
              if (!st.anyKill) st.first = true
              if (Math.hypot(e.u.x - p.x, e.u.z - p.z) > 100) st.sniper = true
            }
            st.anyKill = true
            break
          case 'hit':
            if (e.u === p) st.taken += e.dmg || 0
            else if (e.by === p && e.u && e.u.team !== p.team) st.dealt += e.dmg || 0
            break
          case 'assist': if (e.u === p) st.assists++; break
          case 'cover': if (e.by === p) st.covers++; break
        }
      },
      finish(won) {
        const p = me(), had = get(), before = levelOf(had.xp)
        const xp = 50 + st.kills * 100 + st.assists * 40 + Math.round(st.dealt / 5) + st.covers * 10 + (won ? 150 : 0)
        const medals = []
        if (st.first) medals.push('first')
        if (st.kills >= 4) medals.push('ace')
        if (st.sniper) medals.push('sniper')
        if (st.taken >= p.maxHp && p.alive) medals.push('wall')
        if (st.covers >= 4) medals.push('breaker')
        if (won && !st.died) medals.push('clean')
        const next = { xp: had.xp + xp, battles: had.battles + 1, wins: had.wins + (won ? 1 : 0), medals: { ...had.medals } }
        for (const m of medals) next.medals[m] = (next.medals[m] || 0) + 1
        put(next)
        const after = levelOf(next.xp)
        return { xp, medals, ...after, up: after.level > before.level, total: next.xp, stats: { ...st } }
      },
    }
  }

  /** «Уровень 4 · 45 %» (на 30-м без процентов); bare: без слова (плитка ангара, слово в её подписи). */
  function line(X = {}, bare = false) {
    const v = get(), L = levelOf(v.xp)
    return (bare ? '' : (X.level || 'Level') + ' ') + L.level + (L.level < MAX_LEVEL ? ' · ' + Math.floor((L.into / L.need) * 100) + ' %' : '')
  }
  /** Строки экрана конца боя: опыт и уровень, новый уровень, медали. */
  function endLines(r, X = {}) {
    const out = [(X.xpGain || '+{n} XP').replace('{n}', r.xp) + ' · ' + (X.level || 'Level') + ' ' + r.level + (r.level < MAX_LEVEL ? ' (' + Math.floor((r.into / r.need) * 100) + ' %)' : '')]
    if (r.up) out.unshift(X.levelUp || 'New level!')
    if (r.medals.length) out.push((X.medals || 'Medals') + ': ' + r.medals.map((m) => X['medal' + m.charAt(0).toUpperCase() + m.slice(1)] || m).join(', '))
    return out
  }
  return { get, battle, line, endLines }
}
