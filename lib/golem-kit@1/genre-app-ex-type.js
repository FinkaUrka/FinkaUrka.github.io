// Typed answer of the game-like app engine (genre-app): the answer field and the app's own keyboard of the
// language (Kazakh letters row, Portuguese marks row, a number pad for maths). A physical keyboard works too.
// The comparison ignores case, spaces and dots; one wrong letter in a word of 5+ letters counts with a note.
import { register, upper } from './genre-app-steps.js'
import { KEYBOARDS, matchTyped, squash } from './genre-app-steps2.js'
import { esc } from './genre-app-art-places.js'
import { picHtml, icon } from './genre-app-art-items.js'

const MAX = 40

/** Rows of keys for a step: the layout plus any other characters the answers need (dash, apostrophe, digits). */
function rowsFor(step, lang) {
  const rows = KEYBOARDS[step.kb] || KEYBOARDS.ru
  const have = new Set(rows.join(''))
  const extra = [...new Set(step.a.join('').split(''))].map((c) => (step.kb === 'num' ? c : c.toLocaleLowerCase(lang)))
    .filter((c) => c.trim() && !have.has(c) && !have.has(c.toLowerCase())).slice(0, 6)
  return extra.length ? [extra.join('')].concat(rows) : rows.slice()
}
function keyHtml(ch, lang, num) {
  return '<button type="button" class="ga-key2' + (num ? ' is-num' : '') + '" data-bot="key" data-k="' + esc(ch) + '">' + esc(num ? ch : upper(ch, lang)) + '</button>'
}
function keyboardHtml(rows, lang, num, space, t) {
  const body = rows.map((r, i) => '<div class="ga-krow">' + [...r].map((c) => keyHtml(c, lang, num)).join('') +
    (i === rows.length - 1 ? '<button type="button" class="ga-key2 is-wide" data-bot="bksp" aria-label="' + esc(t('erase')) + '">' + icon('erase') + '</button>' : '') + '</div>').join('')
  const sp = space ? '<div class="ga-krow"><button type="button" class="ga-key2 is-space" data-bot="key" data-k=" " aria-label="space"></button></div>' : ''
  return '<div class="ga-keyboard' + (num ? ' is-num' : '') + '" data-ga="kb">' + body + sp + '</div>'
}
/** Row of pictures to count (maths for kids). */
export function countHtml(count) {
  if (!count || !count.n) return ''
  let out = ''
  for (let i = 0; i < Math.min(20, count.n); i++) out += '<span class="ga-count-pic">' + picHtml(count.pic) + '</span>'
  return '<div class="ga-countrow">' + out + '</div>'
}
/** A string the bot types for a wrong answer: far enough from every right answer to never pass as a typo. */
function wrongText(step, rows) {
  if (step.kb === 'num') return step.a[0] === '7' ? '8' : '7'
  const letters = rows.join('').replace(/[^\p{L}]/gu, '')
  const pick = letters.slice(0, 2) + letters.slice(-1)
  return squash(step.a[0], 'en') === squash(pick, 'en') ? letters.slice(3, 6) : pick
}

function makeType(ctx, step) {
  const lang = ctx.lang, num = step.kb === 'num'
  const rows = rowsFor(step, lang)
  const space = step.a.some((x) => /\s/.test(x.trim()))
  ctx.area.innerHTML = (step.pic ? '<div class="ga-qpic">' + picHtml(step.pic) + '</div>' : '') + countHtml(step.count) +
    '<div class="ga-typefield' + (num ? ' is-num' : '') + '" data-ga="field" role="textbox" aria-live="polite"><span data-ga="typed"></span><i class="ga-caret"></i></div>' +
    keyboardHtml(rows, lang, num, space, ctx.t)
  const S = { text: '', done: false }
  const field = ctx.area.querySelector('[data-ga="field"]'), shown = ctx.area.querySelector('[data-ga="typed"]')
  const draw = () => { shown.textContent = S.text; field.classList.toggle('is-empty', !S.text); ctx.ready(S.text.trim().length > 0) }
  const add = (ch) => { if (S.done || S.text.length >= MAX) return false; S.text += ch; ctx.sound.pop(); draw(); return true }
  const erase = () => { if (S.done || !S.text) return false; S.text = S.text.slice(0, -1); ctx.sound.tap(); draw(); return true }
  ctx.area.querySelectorAll('[data-bot="key"]').forEach((b) => b.addEventListener('click', () => add(b.getAttribute('data-k'))))
  ctx.area.querySelector('[data-bot="bksp"]').addEventListener('click', erase)
  draw()
  const keys = (ch) => ctx.area.querySelector('[data-bot="key"][data-k="' + (ch === '"' ? '' : ch) + '"]')
  return { S, rows, num, add, erase, keys, field, draw }
}

register('type', {
  make(ctx, step) {
    const T = makeType(ctx, step)
    const check = () => {
      if (T.S.done || !T.S.text.trim()) return
      T.S.done = true
      const res = matchTyped(T.S.text, step.a, ctx.lang)
      T.field.classList.add(res === 'wrong' ? 'is-bad' : 'is-ok')
      ctx.area.querySelectorAll('.ga-key2').forEach((b) => { b.disabled = true })
      const note = res === 'typo' ? ctx.t('typoNote', { word: step.a[0] }) : ''
      ctx.finish(res !== 'wrong', { right: { text: step.a[0], pic: step.pic }, why: [note, step.why].filter(Boolean).join(' '), el: T.field })
    }
    let want = null
    return {
      check,
      next(right) {
        if (T.S.done) return null
        if (want === null) want = right ? step.a[0].toLocaleLowerCase(ctx.lang) : wrongText(step, T.rows)
        const have = T.S.text.toLocaleLowerCase(ctx.lang)
        if (!want.startsWith(have)) return ctx.area.querySelector('[data-bot="bksp"]')
        if (have.length >= want.length) return null
        const ch = want[have.length]
        return T.keys(ch) || T.keys(ch.toLowerCase()) || null
      },
      key(e) {
        if (T.S.done) return false
        if (e.key === 'Backspace') { T.erase(); return true }
        if (e.key.length !== 1 || e.ctrlKey || e.metaKey) return false
        if (T.num && !/[\d,.\-/]/.test(e.key)) return false
        if (!T.num && !/[\p{L}\d\s'-]/u.test(e.key)) return false
        return T.add(T.num ? e.key : e.key.toLocaleLowerCase(ctx.lang))
      },
      destroy() { T.S.done = true },
    }
  },
})
