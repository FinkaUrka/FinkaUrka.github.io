// Tap exercises of the game-like app engine (genre-app): learn, choose, pics, truth, many, odd (section 8).
// Each make(ctx, step) returns { check(), next(right), destroy() } and calls ctx.finish exactly once.
// next(right) gives the element a person would press next for a right (or wrong) answer, or null when done.
import { register, shuffled } from './genre-app-steps.js'
import { esc } from './genre-app-art-places.js'
import { picHtml, icon } from './genre-app-art-items.js'
import { countHtml } from './genre-app-ex-type.js'
import { sayerFor, whenVoices } from './genre-app-speech.js'


/** Answer card HTML: picture left (or on top in tiles), text, result mark and the PC key number. */
export function cardHtml(ctx, o, i, tile) {
  const pic = o.pic ? '<span class="ga-card-pic">' + picHtml(o.pic) + '</span>' : ''
  return '<button type="button" class="ga-card' + (tile ? ' ga-tile' : '') + '" data-bot="opt" data-key data-i="' + i + '"><kbd class="ga-key">' + (i + 1) + '</kbd>' + pic +
    '<span class="ga-card-t">' + esc(ctx.A.text(o.text)) + '</span><span class="ga-mark"></span></button>'
}
function marks(area, list) {
  area.querySelectorAll('[data-bot="opt"]').forEach((b, i) => {
    b.disabled = true
    const m = list[i]
    if (m) { b.classList.add(m); b.querySelector('.ga-mark').innerHTML = icon(m === 'is-bad' ? 'cross' : 'check') }
  })
}

// ---------- learn ----------

register('learn', {
  make(ctx, step) {
    // the word is read in its own language (an English word in a Russian app by an English voice), never the UI one
    const say = sayerFor(ctx.A, step.text)
    const hint = step.hint ? ctx.A.text(step.hint) : '', why = step.why ? ctx.A.text(step.why) : ''
    // a note that only repeats the hint is not shown twice
    const extra = why && !(hint && why.toLowerCase().includes(hint.toLowerCase().replace(/[.!]+$/, ''))) ? why : ''
    ctx.area.innerHTML = '<div class="ga-learn">' + (step.pic ? picHtml(step.pic) : '') + '<b>' + esc(step.text) + '</b>' +
      (hint ? '<p>' + esc(hint) + '</p>' : '') + (extra ? '<p class="ga-why">' + esc(extra) + '</p>' : '') +
      (say ? '<button type="button" class="ga-iconbtn" data-ga="say" aria-label="' + esc(ctx.t('sound')) + '">' + icon('sound') + '</button>' : '') + '</div>'
    if (say) ctx.area.querySelector('[data-ga="say"]').addEventListener('click', () => say(step.text))
    else {
      // the voices came after the card was drawn: the speaker button is added then
      const box = ctx.area.querySelector('.ga-learn')
      const stop = whenVoices(() => {
        const late = sayerFor(ctx.A, step.text)
        if (!late || !box || !box.isConnected || box.querySelector('[data-ga="say"]')) return
        box.insertAdjacentHTML('beforeend', '<button type="button" class="ga-iconbtn" data-ga="say" aria-label="' + esc(ctx.t('sound')) + '">' + icon('sound') + '</button>')
        box.querySelector('[data-ga="say"]').addEventListener('click', () => late(step.text))
      })
      setTimeout(stop, 8000)
    }
    ctx.ready(true)
    return { check() { ctx.finish(true, {}) }, next: () => null, destroy() {} }
  },
})

// ---------- choose and pics ----------

function pickOne(ctx, step, tile) {
  const opts = shuffled(ctx.rng, [step.a].concat(step.wrong))
  ctx.area.innerHTML = countHtml(step.count) + '<div class="' + (tile ? 'ga-grid2' : 'ga-cards') + '">' + opts.map((o, i) => cardHtml(ctx, o, i, tile)).join('') + '</div>'
  const cards = [...ctx.area.querySelectorAll('[data-bot="opt"]')]
  let sel = -1, done = false
  const check = () => {
    if (done || sel < 0) return
    done = true
    const ok = opts[sel] === step.a
    const ai = opts.indexOf(step.a)
    marks(ctx.area, opts.map((o, i) => (i === ai ? 'is-ok' : i === sel ? 'is-bad' : '')))
    ctx.finish(ok, { right: step.a, why: step.why, el: cards[ai] })
  }
  cards.forEach((b, i) => b.addEventListener('click', () => {
    if (done) return
    sel = i
    cards.forEach((x) => x.classList.toggle('is-sel', x === b))
    ctx.sound.pop()
    if (step.gap) ctx.gap(opts[i].text)
    ctx.ready(true)
    if (ctx.instant) check()
  }))
  return {
    check,
    next(right) {
      const ai = opts.indexOf(step.a)
      const want = right ? ai : (ai + 1) % opts.length
      return done || sel === want ? null : cards[want]
    },
    destroy() { done = true },
  }
}
register('choose', { make: (ctx, step) => pickOne(ctx, step, false) })
register('pics', { make: (ctx, step) => pickOne(ctx, step, true) })
register('odd', {
  make(ctx, step) {
    const s = { a: step.odd, wrong: step.rest, why: step.why }
    return pickOne(Object.assign({}, ctx, { instant: true }), s, true)
  },
})

// ---------- truth ----------

register('truth', {
  make(ctx, step) {
    ctx.area.innerHTML = '<div class="ga-yesno"><button type="button" class="ga-card ga-yes" data-bot="opt" data-key data-v="1">' + icon('check') + '<span>' + esc(ctx.t('isTrue')) + '</span><span class="ga-mark"></span></button>' +
      '<button type="button" class="ga-card ga-no" data-bot="opt" data-key data-v="0">' + icon('cross') + '<span>' + esc(ctx.t('isFalse')) + '</span><span class="ga-mark"></span></button></div>'
    const btns = [...ctx.area.querySelectorAll('[data-bot="opt"]')]
    let done = false
    const answer = (v) => {
      if (done) return
      done = true
      ctx.sound.pop()
      const right = step.a ? 0 : 1
      marks(ctx.area, btns.map((b, i) => (i === right ? 'is-ok' : i === v ? 'is-bad' : '')))
      ctx.finish(v === right, { right: { text: step.a ? ctx.t('isTrue') : ctx.t('isFalse') }, why: step.why, el: btns[right] })
    }
    btns.forEach((b, i) => b.addEventListener('click', () => answer(i)))
    return {
      check() {},
      next: (right) => (done ? null : btns[(step.a ? 0 : 1) ^ (right ? 0 : 1)]),
      destroy() { done = true },
    }
  },
})

// ---------- many ----------

register('many', {
  make(ctx, step) {
    const opts = shuffled(ctx.rng, step.a.concat(step.wrong))
    const isRight = (o) => step.a.includes(o)
    ctx.area.innerHTML = '<p class="ga-cap ga-count" data-ga="count"></p><div class="ga-cards">' + opts.map((o, i) => cardHtml(ctx, o, i, false)).join('') + '</div>'
    const cards = [...ctx.area.querySelectorAll('[data-bot="opt"]')]
    const sel = new Set()
    let done = false
    const count = () => { ctx.area.querySelector('[data-ga="count"]').textContent = ctx.t('pickedOf', { n: sel.size, m: step.a.length }) }
    count()
    cards.forEach((b, i) => b.addEventListener('click', () => {
      if (done) return
      if (sel.has(i)) sel.delete(i); else sel.add(i)
      b.classList.toggle('is-sel', sel.has(i))
      ctx.sound.pop(); count(); ctx.ready(sel.size > 0)
    }))
    const check = () => {
      if (done || !sel.size) return
      done = true
      const ok = opts.every((o, i) => isRight(o) === sel.has(i))
      marks(ctx.area, opts.map((o, i) => (sel.has(i) ? (isRight(o) ? 'is-ok' : 'is-bad') : isRight(o) ? 'is-miss' : '')))
      ctx.finish(ok, { right: { text: step.a.map((o) => o.text).join(', ') }, why: step.why, el: cards[opts.findIndex(isRight)] })
    }
    return {
      check,
      next(right) {
        if (done) return null
        const wi = opts.findIndex((x) => !isRight(x))
        const want = opts.map((o, i) => (right ? isRight(o) : i === (wi >= 0 ? wi : opts.findIndex(isRight))))
        const i = want.findIndex((w, k) => w !== sel.has(k))
        return i < 0 ? null : cards[i]
      },
      destroy() { done = true },
    }
  },
})
