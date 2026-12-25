/*
 * genre-crowd-bot.js: бот-проходчик движка «толпа» (genre-crowd.js). Видит только снимок игры (sim.snapshot(),
 * он же Golem.test.state) и жмёт те же кнопки, что игрок: влево и вправо, ворота и пушка (defend), атака и строй
 * (battle). Одна политика в браузере (Golem.test.autoplay) и в расчёте баланса на node (тесты).
 *
 *   const bot = makeBot(skill); const k = bot.decide(state, seconds)  -> { left, right, gate, cannon, attack, form }
 *
 * run: перебирает места поперёк дороги и считает, сколько бойцов останется у ближних предметов на этом месте
 *   (ворота по сторонам, ездящие ворота и пилы там, где будут в миг прохода, провалы, молоты, завалы, ящики,
 *   бонусы, враги своей полосы на развилке); держится лучшего. defend: ведёт поток в полосу, где ворота
 *   умножают сильнее и где враги ближе к линии; монеты сначала на ворота в своей полосе, потом на пушки.
 * battle: войско в полосу полка, что ближе всех к линии; линия, пока полк далеко (огонь), клин и атака, когда
 *   близко или слабее нас; против великана каре.
 * skill 1 «уверенный»: видит на 34 м, без задержки; 0.5 «средний»: 22 м, задержка 0,2 с, путает похожие ворота.
 */
const gateMath = (n, g) => {
  if (!g) return n
  const v = g.v
  return g.op === '+' ? n + v : g.op === '-' ? Math.max(0, n - v) : g.op === 'x' ? n * v : g.op === '/' ? (n > 0 ? Math.max(1, Math.floor(n / v)) : 0) : n
}
const overlap = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0))
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))

export function makeBot(skill = 1) {
  const K = skill >= 0.9 ? { see: 34, delay: 0, slip: 0 } : skill >= 0.4 ? { see: 22, delay: 0.2, slip: 0.25 } : { see: 14, delay: 0.4, slip: 0.5 }
  let last = null, lastT = -9, seed = 7
  const slips = new Map()
  // Ошибка бота по предмету: решается один раз по зерну (повторяемо).
  const slip = (id, p) => { if (!slips.has(id)) { seed = (seed * 16807) % 2147483647; slips.set(id, seed / 2147483647 < p) } return slips.get(id) }

  function decide(s, t) {
    if (!s || s.phase !== 'play') return {}
    if (K.delay && last && t - lastT < K.delay) return last
    const out = s.mode === 'defend' ? defend(s) : s.mode === 'battle' ? battle(s) : run(s)
    last = out; lastT = t
    return out
  }

  // ---------- run ----------
  function value(s, x, items, region) {
    let c = s.n
    const ax = s.ax, speed = Math.max(1, s.speed)
    for (const it of items) {
      const tt = Math.max(0, it.dd) / speed, at = s.t + tt
      const x0 = x - ax, x1 = x + ax
      switch (it.kind) {
        case 'gate': if (!it.used) {
          // У середины сторона не наверняка: считаем худшую. Путает только похожие ворота (как M.gates).
          const a = gateMath(c, it.left), b = gateMath(c, it.right)
          if (Math.abs(x) < 0.3) { c = Math.min(a, b); break }
          const mine = x < 0 ? a : b, other = x < 0 ? b : a
          c = mine < other && slip('g' + it.id + '_' + it.d, K.slip * Math.min(a, b) / Math.max(1, a, b)) ? other : mine
        } break
        case 'single': if (!it.used && Math.abs(x - it.x) <= it.w / 2 - 0.15) c = gateMath(c, it.g); break
        case 'moving': if (!it.used) { const gx = it.amp * Math.sin((at / it.period) * Math.PI * 2 + it.phase); if (Math.abs(x - gx) < 1.1) c = gateMath(c, it.g) * (tt > 1.5 ? 0.97 : 1) } break
        case 'saw': { const sx = it.amp * Math.sin((at / it.period) * Math.PI * 2 + it.phase); const f = overlap(x0, x1, sx - 1.5, sx + 1.5) / Math.max(0.2, x1 - x0); c -= c * f * 0.75; break }
        case 'pit': { const f = overlap(x0, x1, it.a - 0.25, it.b + 0.25) / Math.max(0.2, x1 - x0); c -= c * f; break }
        case 'hammer': { const f = overlap(x0, x1, it.a - 0.25, it.b + 0.25) / Math.max(0.2, x1 - x0); c -= c * f * 0.7; break }
        case 'wall': if (!it.dead && overlap(x0, x1, it.a, it.b) > 0.1) { const need = it.hp / Math.max(0.1, s.dps); c -= need < tt * 0.75 ? 0 : c * 0.3 * it.hp / Math.max(1, it.max) + 2 } break
        case 'crate': if (!it.got && overlap(x0, x1, it.x - it.w / 2, it.x + it.w / 2) > 0.1) {
          const need = it.hp / Math.max(0.1, s.dps), gain = it.drop === 'weapon' ? c * 0.15 + 2 : c * 0.3
          c += it.dead || need < tt * (0.85 - 0.3 * K.slip) ? gain : -(c * 0.3 * it.hp / Math.max(1, it.max) + 2)
        } break
        case 'cannon': case 'shield': case 'hero': if (!it.got && Math.abs(x - it.x) < ax + 0.6) c += it.kind === 'cannon' ? c * 0.3 + 4 : it.kind === 'hero' ? c * 0.25 + 2 : c * 0.08 + 1; break
        case 'enemies': if (it.region && x >= it.region[0] - 0.1 && x <= it.region[1] + 0.1) c -= it.count * it.power * 0.8; break
      }
      c = Math.max(0, c)
    }
    // На развилке нельзя стоять у разделителя.
    if (region && region.div && Math.abs(x) < region.div + ax) c -= 0.5
    return c
  }
  function run(s) {
    const items = (s.items || []).filter((it) => it.dd > -1 && it.dd < K.see)
    // Решающая группа: предметы до первого решения и вплотную за ним (меньше 7 м), дальше можно успеть перейти.
    const deciding = items.filter((it) => !(it.kind === 'enemies' && !it.region) && !((it.kind === 'gate' || it.kind === 'single' || it.kind === 'moving') && it.used))
    const first = deciding[0]
    const group = first ? deciding.filter((it) => it.dd <= first.dd + 7) : []
    const fork = (s.segs || []).find((g) => g.kind === 'fork' && g.d1 > 0 && g.d0 < (first ? first.dd + 8 : 12))
    const hw = s.hw, ax = Math.min(s.reach !== undefined ? s.reach : s.ax, hw - 0.3)
    let best = 0, bv = -Infinity
    for (let i = 0; i <= 24; i++) {
      const x = -hw + ax + (2 * (hw - ax)) * i / 24
      if (fork && Math.abs(x) < fork.div + Math.min(s.ax, (hw - fork.div) / 2 - 0.1)) continue
      const v = group.length ? value(s, x, group, fork) : -Math.abs(x) * 0.1
      const score = v - Math.abs(x - s.x) * 0.002 * Math.max(1, s.n)
      if (score > bv + 1e-9) { bv = score; best = x }
    }
    const dx = best - s.x
    return { left: dx < -0.18, right: dx > 0.18, target: Math.round(best * 10) / 10 }
  }

  // ---------- defend ----------
  const gateGain = (g) => (!g ? 1 : g.op === 'x' ? g.v : g.op === '+' ? 1 + g.v / 8 : g.op === '-' ? Math.max(0.1, 1 - g.v / 10) : 1 / g.v)
  function defend(s) {
    const L = s.lanes || [-2.8, 0, 2.8], n = L.length
    const mult = L.map((_, i) => (s.gates || []).filter((g) => g.lane === i).reduce((m, g) => m * gateGain(g.g), 1))
    // Угроза полосы: сила пачек врагов, чем ближе к линии, тем важнее; великан тоже. Свои пушки полосы её снижают.
    const threat = L.map(() => 0)
    for (const f of s.foes || []) threat[f[0]] += f[2] * f[3] * Math.exp(-f[1] / 20)
    if (s.boss && s.boss.kind === 'giant' && !s.boss.dead) threat[s.boss.lane] += 25 + 40 * Math.exp(-s.boss.d / 25)
    const cover = L.map((_, i) => ((s.cannons || []).includes(i) ? 0.5 * s.rate * mult[i] * 2 : 0))
    let lane = s.lane, best = -Infinity
    for (let i = 0; i < n; i++) {
      const v = threat[i] - cover[i] + Math.log(mult[i] + 0.01) * 0.5 + (i === s.lane ? 0.8 : 0)
      if (v > best) { best = v; lane = i }
    }
    const out = {}
    let want = lane
    // Монеты: ворота ×2 в полосе потока, потом пушки в полосах без пушки, где угроза больше.
    if (s.coins >= s.costs.gate && s.placed < s.maxGates) { if (s.lane === lane && Math.abs(s.x - L[lane]) < 0.5) out.gate = true }
    else if (s.coins >= s.costs.cannon && s.cannons.length < s.maxCannons && s.placed >= 1) {
      const free = [0, 1, 2].filter((i) => !s.cannons.includes(i)).sort((a, b) => threat[b] - threat[a] || Math.abs(a - 1) - Math.abs(b - 1))
      if (free.length) { want = free[0]; if (s.lane === want && Math.abs(s.x - L[want]) < 0.5) out.cannon = true }
    }
    const dx = L[want] - s.x
    out.left = dx < -0.2; out.right = dx > 0.2
    return out
  }

  // ---------- battle ----------
  function battle(s) {
    const regs = (s.regs || []).filter((r) => r.n > 0)
    const out = {}
    let tgt = null
    if (regs.length) {
      // Самый срочный: ближе к линии; среди равных сильнее.
      tgt = regs.slice().sort((a, b) => (a.march ? a.d : a.d + 20) - (b.march ? b.d : b.d + 20) - (a.n * a.power - b.n * b.power) * 0.02)[0]
    }
    const B = s.boss && !s.boss.dead ? s.boss : null
    const tx = tgt ? tgt.x : B ? B.x : 0
    const dx = tx - s.x
    out.left = dx < -0.3; out.right = dx > 0.3
    const lane = Math.abs(dx) < 1
    if (tgt) {
      const gap = tgt.d - s.d, weak = s.n > tgt.n * tgt.power * 1.5
      const go = lane && (gap < 8 + s.az || (weak && gap < 22) || (!tgt.march && gap < 26 && weak))
      out.form = gap < 12 || go || s.charge ? 'wedge' : 'line'
      if (go && !s.charge) out.attack = true
    } else if (B) {
      out.form = B.kind === 'giant' ? 'square' : 'wedge'
      if (lane && !s.charge && (B.kind === 'fortress' || B.d - s.d < 14)) out.attack = true
    } else out.form = 'line'
    if (out.form === s.form) delete out.form
    return out
  }

  return { decide }
}

// Решение бота -> нажатия: { left, right, gate, cannon, attack, f1, f2, f3 } (как у игрока).
export function keysOf(d) {
  return { left: !!d.left, right: !!d.right, gate: !!d.gate, cannon: !!d.cannon, attack: !!d.attack, f1: d.form === 'line', f2: d.form === 'wedge', f3: d.form === 'square' }
}
// Нажатия -> ввод шага игры (тот же путь у игрока в genre-crowd.js).
export function inputOf(k) {
  return { steer: (k.right ? 1 : 0) - (k.left ? 1 : 0), gate: !!k.gate, cannon: !!k.cannon, attack: !!k.attack, form: k.f1 ? 'line' : k.f2 ? 'wedge' : k.f3 ? 'square' : undefined }
}
export { clamp }
