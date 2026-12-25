/*
 * genre-match3-bot.js: бот-проходчик движка genre-match3.js. Видит поле (createBoard) и решает, какие две соседние
 * фишки поменять. В браузере genre-match3.js делает этот ход тем же вводом, что игрок (два касания по клеткам),
 * на node тесты зовут board.swap.
 *
 *   const bot = makeBot(skill, seed); const [a, b] = bot.decide(board)
 *
 * Каждый допустимый ход пробуется на копии поля со своим зерном падения (будущих фишек бот не знает): ценность это
 * продвижение целей уровня (доля от нужного), особые фишки, предметы ближе к низу, очки; победа важнее всего.
 * skill 1 «уверенный»: лучший ход; 0.5 «средний»: чаще берёт случайный из хороших и не смотрит на особые фишки.
 */
import { makeRng } from './genre-match3-board.js'

export function makeBot(skill = 1, seed = 1) {
  const rnd = makeRng(seed * 7919 + 17)
  const good = skill >= 0.9

  // Предметы: сумма строк (ниже значит ближе к выходу). Слои препятствия вида k на поле.
  // Собранный предмет считается ниже нижнего ряда, иначе бот боялся бы его забирать.
  const depth = (b) => b.cells.reduce((n, c, i) => n + (c.t && c.t.item ? Math.floor(i / b.w) : 0), 0) + b.S.dropped * (b.h + 1)
  const layers = (b, k) => b.cells.reduce((n, c) => n + (c.on ? c[k] : 0), 0)
  function value(b0, b1, s0) {
    const s1 = b1.S
    if (s1.won) return 1e6 + s1.score
    let v = 0
    const g0 = b0.goals(), g1 = b1.goals()
    g1.forEach(([kind, have, need], k) => {
      const left = need - g0[k][1]
      if (left <= 0) return
      const got = Math.min(have, need) - g0[k][1]
      v += (got / need) * 1000 + (got >= left ? 400 : 0)
      if (kind === 'drop') v += (depth(b1) - depth(b0)) * 70
      // Удар по двухслойному препятствию тоже продвигает цель, хоть клетка ещё не чиста.
      if (kind === 'ice' || kind === 'jelly' || kind === 'crate') v += ((layers(b0, kind) - layers(b1, kind)) / need) * 400
    })
    v += (s1.score - s0) * 0.04
    if (good) v += (s1.made - b0.S.made) * 60
    if (s1.lost) v -= 1e5
    return v
  }

  // Ценность каждого хода на копии поля: [{ a, b, v, c }] от лучшего.
  function rank(board) {
    return board.allMoves().map(([a, b]) => {
      const c = board.clone(1 + Math.floor(rnd() * 1e9))
      c.swap(a, b)
      return { a, b, v: value(board, c, board.S.score), c }
    }).sort((p, q) => q.v - p.v)
  }
  function decide(board) {
    const scored = rank(board)
    if (!scored.length) return null
    // «Уверенный» смотрит на ход вперёд у четырёх лучших и у ходов под предметами (подготовка ряда под предметом
    // сама по себе ничего не даёт, а следующим ходом роняет его): что даст следующий ход после этого.
    if (good && scored.length > 1 && scored[0].v < 1e6) {
      const w = board.w, items = board.cells.map((c, i) => (c.t && c.t.item ? i : -1)).filter((i) => i >= 0)
      const under = (m) => items.some((it) => [m.a, m.b].some((j) => Math.abs((j % w) - (it % w)) <= 1 && Math.floor(j / w) > Math.floor(it / w)))
      const pool = [...new Set([...scored.slice(0, 4), ...scored.filter(under).slice(0, 8)])]
      for (const m of pool) {
        if (m.c.S.won || m.c.S.lost) continue
        const next = rank(m.c)[0]
        if (next) m.v += next.v * 0.6
      }
      scored.sort((p, q) => q.v - p.v)
    }
    let m = scored[0]
    if (!good && rnd() < 0.45) m = scored[Math.floor(rnd() * Math.min(scored.length, 6))]
    return [m.a, m.b]
  }
  return { decide, skill }
}
