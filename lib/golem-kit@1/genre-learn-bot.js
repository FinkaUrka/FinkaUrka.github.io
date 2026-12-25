/*
 * genre-learn-bot.js: бот-проверщик движка «учебная игра». Видит только снимок игры (game.snapshot(): место в игре и
 * ключ ответа) и жмёт те же действия, что игрок с клавиатуры (press в genre-learn-run.js): цифры, стрелки, Enter.
 *
 * makeBot(skill, seed).decide(s) → { press: [действия по очереди], axis: { x, y } (прогулка), wait: мс }.
 * skill 1 отвечает по ключу; ниже ошибается чаще (0,5: примерно каждое седьмое задание), чтобы проверка видела разбор
 * ошибки, потерю жизни и повтор. Без DOM: тесты проходят им каждую тему стенда без браузера.
 */
import { mulberry } from './genre-learn-math.js'

export function makeBot(skill = 1, seed = 1) {
  const rng = mulberry(seed * 13 + 7)
  const k = Math.max(0, Math.min(1, skill))
  let id = '', miss = false, dashed = false, sent = ''
  const out = (press, wait, axis) => ({ press: press || [], wait: wait === undefined ? 90 : wait, axis: axis || { x: 0, y: 0 } })
  function decide(s) {
    if (!s || s.phase === 'idle' || s.phase === 'done' || s.phase === 'lost') return out([], 120)
    const ph = s.phase
    if (ph === 'intro' || ph === 'review' || ph === 'stopEnd' || ph === 'final') return out(['go'], 260)
    if (ph === 'feedback') return out(['go'], 220)
    if (ph === 'travel') {
      if (!s.walk) return out(['go'], 200)
      // Прогулка: к ближнему невыполненному, рядом Enter.
      let best = null, bd = 1e9
      s.walk.spots.forEach((p, i) => { if (p.done) return; const d = Math.hypot(p.x - s.walk.x, p.y - s.walk.y); if (d < bd) { bd = d; best = i } })
      if (best === null) return out([], 150)
      if (s.walk.near === best) return out(['go'], 200)
      const p = s.walk.spots[best], dx = p.x - s.walk.x, dy = p.y - s.walk.y
      return out([], 60, { x: Math.abs(dx) > 0.25 ? Math.sign(dx) : 0, y: Math.abs(dy) > 0.25 ? Math.sign(dy) : 0 })
    }
    if (ph !== 'task') return out([], 100)
    // Новое задание: ошибётся ли бот в этот раз.
    const now = s.level + ':' + (s.task ? s.task.n : 'b') + ':' + (s.review ? 'r' : '') + ':' + (s.board ? s.board.found : '')
    if (now !== id) { id = now; miss = rng() > 0.7 + k * 0.3; dashed = false; sent = '' }
    if (s.board) return pairs(s.board)
    if (s.lanes) {
      const L = s.lanes, want = miss ? (s.key.pick + 1) % L.n : s.key.pick
      if (L.lane < want) return out(['right'], 110)
      if (L.lane > want) return out(['left'], 110)
      if (!dashed) { dashed = true; return out(['up'], 120) }
      return out([], 80)
    }
    const key = s.key || {}
    if (key.pick !== undefined) {
      let i = key.pick
      if (miss) { for (let t = 1; t < s.options; t++) { const c = (key.pick + t) % s.options; if (!s.hidden.includes(c)) { i = c; break } } }
      return out(['n' + (i + 1)], 200)
    }
    if (key.digits !== undefined) {
      // Набрать число: неверный хвост стереть, потом по одной клавише, Enter.
      const want = miss ? String((parseInt(key.digits.replace(/\D/g, ''), 10) || 0) + 1) : key.digits
      // Минус ставится в начало в любой момент: сначала цифры, потом знак.
      const neg = want.startsWith('-'), body = neg ? want.slice(1) : want, typed = s.typed.replace('-', '')
      if (!body.startsWith(typed)) return out(['back'], 70)
      if (typed.length < body.length) { const ch = body[typed.length]; return out([ch === '.' ? 'dot' : 'n' + ch], 70) }
      if (neg !== s.typed.startsWith('-')) return out(['minus'], 70)
      return out(['go'], 200)
    }
    if (key.order) {
      const want = miss && key.order.length > 1 ? [key.order[1], key.order[0]].concat(key.order.slice(2)) : key.order
      if (s.picked.length === want.length && s.picked.every((v, i) => v === want[i])) return out(['go'], 200)
      if (!s.picked.every((v, i) => v === want[i])) return out(['back'], 70)
      const t = want[s.picked.length]
      return out(['n' + (t === 9 ? 0 : t + 1)], 80)
    }
    if (key.pairs) {
      const l = key.pairs.findIndex((r, i) => !s.matched.includes(i))
      if (l < 0) return out([], 100)
      if (s.sel < 0) return out(['n' + (l + 1)], 90)
      if (s.sel !== l) return out(['n' + (key.pairs[s.sel] + 1)], 90)
      // Один раз ошибиться парой: задание засчитается с ошибкой.
      if (miss && sent !== 'miss') { const other = key.pairs.findIndex((r, i) => i !== l && !s.matched.includes(i)); if (other >= 0) { sent = 'miss'; return out(['n' + (key.pairs[other] + 1)], 90) } }
      return out(['n' + (key.pairs[l] + 1)], 90)
    }
    return out([], 100)
  }
  // Поле пар: открыть карточку и её пару; курсор ведём стрелками по сетке.
  function pairs(B) {
    if (B.wait) return out([], 120)
    let target = -1
    if (B.open.length === 1) {
      const p = B.cards[B.open[0]]
      target = B.cards.findIndex((c, i) => c === p && i !== B.open[0])
      if (miss && sent !== 'miss') { const other = B.cards.findIndex((c, i) => c >= 0 && c !== p && !B.open.includes(i)); if (other >= 0) target = other }
    } else target = B.cards.findIndex((c) => c >= 0)
    if (target < 0) return out([], 120)
    const cx = B.cursor % B.cols, cy = Math.floor(B.cursor / B.cols), tx = target % B.cols, ty = Math.floor(target / B.cols)
    if (cy !== ty) return out([cy < ty ? 'down' : 'up'], 60)
    if (cx !== tx) return out([cx < tx ? 'right' : 'left'], 60)
    if (B.open.length === 1 && miss) sent = 'miss'
    return out(['go'], 140)
  }
  return { decide }
}
