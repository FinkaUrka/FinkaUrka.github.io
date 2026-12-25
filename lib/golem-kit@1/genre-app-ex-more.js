// More exercises of the game-like app engine (genre-app): cards (flip a card, then "I know" or "repeat"),
// dialog (a short chat: pick your reply, the other side answers) and timeline (put events on dated slots).
// Each make(ctx, step) returns { check(), next(right), destroy() } and calls ctx.finish exactly once.
import { register, shuffled } from './genre-app-steps.js'
import { esc } from './genre-app-art-places.js'
import { picHtml, icon } from './genre-app-art-items.js'

const later = (ctx, ms, fn) => setTimeout(fn, ctx.fast ? 0 : ms)
// keep short date tails together ('до н. э.', 'BC') so a long date breaks once, not before the last letter
const glueDate = (s) => s.replace(/ (?=\S{1,3}(?: |$))/g, ' ')

// ---------- cards ----------

function cardHtml(ctx, c) {
  return '<button type="button" class="ga-flip" data-bot="flip" aria-live="polite"><span class="ga-flip-in">' +
    '<span class="ga-flip-f">' + (c.pic ? '<span class="ga-flip-pic">' + picHtml(c.pic) + '</span>' : '') + '<b>' + esc(ctx.A.text(c.front)) + '</b><small>' + esc(ctx.t('tapToFlip')) + '</small></span>' +
    '<span class="ga-flip-b"><b>' + esc(ctx.A.text(c.back)) + '</b><small>' + esc(ctx.A.text(c.front)) + '</small></span></span></button>'
}
register('cards', {
  make(ctx, step) {
    const S = { queue: step.cards.map((c, i) => i), again: new Set(), first: 0, flipped: false, done: false, busy: false }
    ctx.area.innerHTML = '<div class="ga-flashwrap"><p class="ga-cap ga-count" data-ga="left"></p><div class="ga-flash" data-ga="deck"></div>' +
      '<div class="ga-flashbtns"><button type="button" class="ga-btn is-ghost" data-bot="again" disabled>' + icon('back') + '<span>' + esc(ctx.t('repeat')) + '</span></button>' +
      '<button type="button" class="ga-btn is-ok" data-bot="know" disabled>' + icon('check') + '<span>' + esc(ctx.t('iKnow')) + '</span></button></div></div>'
    const deck = ctx.area.querySelector('[data-ga="deck"]'), again = ctx.area.querySelector('[data-bot="again"]'), know = ctx.area.querySelector('[data-bot="know"]')
    const show = () => {
      S.flipped = false
      const i = S.queue[0]
      deck.innerHTML = cardHtml(ctx, step.cards[i])
      ctx.area.querySelector('[data-ga="left"]').textContent = (step.cards.length - S.queue.length + 1) + ' / ' + step.cards.length
      again.disabled = true; know.disabled = true
      deck.querySelector('[data-bot="flip"]').addEventListener('click', () => {
        if (S.done || S.busy) return
        S.flipped = !S.flipped
        deck.querySelector('.ga-flip').classList.toggle('is-back', S.flipped)
        ctx.sound.pop()
        again.disabled = !S.flipped; know.disabled = !S.flipped
      })
    }
    const rate = (ok) => {
      if (S.done || S.busy || !S.flipped) return
      S.busy = true
      const i = S.queue[0]
      if (ok && !S.again.has(i)) S.first++
      if (!ok && !S.again.has(i)) { S.again.add(i); S.queue = S.queue.slice(1).concat([i]) } else S.queue = S.queue.slice(1)
      ctx.sound[ok ? 'ok' : 'tap'](1)
      deck.querySelector('.ga-flip').classList.add(ok ? 'is-gone-r' : 'is-gone-l')
      later(ctx, 260, () => {
        S.busy = false
        if (S.queue.length) return show()
        S.done = true
        ctx.finish(true, { note: ctx.t('cardsKnown', { n: S.first, m: step.cards.length }) })
      })
    }
    again.addEventListener('click', () => rate(false))
    know.addEventListener('click', () => rate(true))
    show()
    return {
      check() {},
      next(right) {
        if (S.done || S.busy) return null
        if (!S.flipped) return deck.querySelector('[data-bot="flip"]')
        return !right && !S.again.has(S.queue[0]) ? again : know
      },
      destroy() { S.done = true },
    }
  },
})

// ---------- dialog ----------

function npcBubble(ctx, who, text) {
  const c = ctx.A.who(who === 'guide' && ctx.A.theme.heroIsGuide ? 'hero' : who)
  return '<div class="ga-msg is-them"><span class="ga-avatar">' + (c ? ctx.A.face(c, 'talk') : '') + '</span><p>' + esc(ctx.A.text(text)) + '</p></div>'
}
const youBubble = (ctx, text, cls) => '<div class="ga-msg is-you' + (cls ? ' ' + cls : '') + '"><p>' + esc(ctx.A.text(text)) + '</p></div>'

register('dialog', {
  make(ctx, step) {
    ctx.area.innerHTML = '<div class="ga-chat" data-ga="chat"></div><div class="ga-cards ga-replies2" data-ga="opts"></div>'
    const chat = ctx.area.querySelector('[data-ga="chat"]'), opts = ctx.area.querySelector('[data-ga="opts"]')
    const S = { i: 0, busy: false, done: false, mistakes: 0, missed: null, list: [] }
    const post = (html) => { chat.insertAdjacentHTML('beforeend', html); chat.lastElementChild.scrollIntoView({ block: 'nearest' }) }
    const turn = () => {
      const t = step.turns[S.i]
      if (t.say) post(npcBubble(ctx, step.who, t.say))
      S.list = shuffled(ctx.rng, [t.a].concat(t.wrong))
      opts.innerHTML = S.list.map((x, k) => '<button type="button" class="ga-card ga-reply2" data-bot="opt" data-key data-i="' + k + '"><span>' + esc(ctx.A.text(x)) + '</span><span class="ga-mark"></span></button>').join('')
      opts.querySelectorAll('[data-bot="opt"]').forEach((b) => b.addEventListener('click', () => pick(+b.getAttribute('data-i'))))
      S.busy = false
    }
    const end = () => {
      S.done = true
      opts.innerHTML = ''
      if (step.end) post(npcBubble(ctx, step.who, step.end))
      const t = S.missed || step.turns[step.turns.length - 1]
      ctx.finish(S.mistakes === 0, { right: { text: t.a }, why: t.why, el: chat })
    }
    const pick = (k) => {
      if (S.busy || S.done) return
      S.busy = true
      const t = step.turns[S.i], ok = S.list[k] === t.a
      const btns = [...opts.querySelectorAll('[data-bot="opt"]')]
      btns.forEach((b, j) => { b.disabled = true; if (S.list[j] === t.a) b.classList.add('is-ok'); else if (j === k) b.classList.add('is-bad') })
      if (ok) ctx.sound.ok(S.i + 1); else { ctx.sound.bad(); S.mistakes++; if (!S.missed) S.missed = t }
      later(ctx, ok ? 260 : 750, () => {
        post(youBubble(ctx, t.a, ok ? '' : 'is-fixed'))
        S.i++
        opts.innerHTML = ''
        later(ctx, 380, () => (S.i < step.turns.length ? turn() : end()))
      })
    }
    turn()
    return {
      check() {},
      next(right) {
        if (S.busy || S.done) return null
        const t = step.turns[S.i]
        const want = right ? S.list.indexOf(t.a) : S.list.findIndex((x) => x !== t.a)
        return opts.querySelector('[data-bot="opt"][data-i="' + want + '"]')
      },
      destroy() { S.done = true },
    }
  },
})

// ---------- timeline ----------

register('timeline', {
  make(ctx, step) {
    let idx = shuffled(ctx.rng, step.items.map((x, i) => i))
    if (idx.every((v, i) => v === i)) idx = idx.slice(1).concat(idx[0])
    const S = { slots: step.items.map(() => -1), done: false }
    // the date column fits the longest date ('1973' narrow, 'about 3100 BC' wide in two lines of a smaller size)
    const longest = Math.max.apply(null, step.items.map((x) => x.date.length))
    const tl = longest <= 5 ? '' : longest <= 9 ? ' style="--tl-date:96px"' : ' style="--tl-date:118px" data-long'
    const draw = () => {
      ctx.area.innerHTML = '<ol class="ga-tl" data-ga="line"' + tl + '>' + step.items.map((x, i) => '<li class="ga-tl-row"><span class="ga-tl-date">' + glueDate(esc(x.date)) + '</span><span class="ga-tl-dot"></span>' +
        '<button type="button" class="ga-tl-slot' + (S.slots[i] >= 0 ? ' is-full' : '') + '" data-slot="' + i + '"' + (S.slots[i] < 0 ? ' disabled' : '') + '>' + (S.slots[i] >= 0 ? esc(step.items[S.slots[i]].text) : '') + '<span class="ga-mark"></span></button></li>').join('') + '</ol>' +
        '<div class="ga-cards ga-tl-bank" data-ga="bank">' + idx.filter((v) => !S.slots.includes(v)).map((v) => '<button type="button" class="ga-card" data-bot="opt" data-key data-v="' + v + '"><span>' + esc(step.items[v].text) + '</span></button>').join('') + '</div>'
      ctx.area.querySelectorAll('[data-bot="opt"]').forEach((b) => b.addEventListener('click', () => {
        if (S.done) return
        const free = S.slots.indexOf(-1)
        if (free < 0) return
        S.slots = S.slots.map((x, i) => (i === free ? +b.getAttribute('data-v') : x)); ctx.sound.pop(); draw()
      }))
      ctx.area.querySelectorAll('[data-slot]').forEach((b) => b.addEventListener('click', () => {
        if (S.done) return
        const k = +b.getAttribute('data-slot')
        S.slots = S.slots.map((x, i) => (i === k ? -1 : x)); ctx.sound.tap(); draw()
      }))
      ctx.ready(!S.slots.includes(-1))
    }
    draw()
    const check = () => {
      if (S.done || S.slots.includes(-1)) return
      S.done = true
      const ok = S.slots.every((v, i) => v === i)
      ctx.area.querySelectorAll('[data-slot]').forEach((b, i) => { const hit = S.slots[i] === i; b.disabled = true; b.classList.add(hit ? 'is-ok' : 'is-bad'); b.querySelector('.ga-mark').innerHTML = icon(hit ? 'check' : 'cross') })
      ctx.finish(ok, { right: { text: step.items.map((x) => x.date + ': ' + x.text).join('; ') }, why: step.why, el: ctx.area.querySelector('[data-ga="line"]') })
    }
    return {
      check,
      next(right) {
        if (S.done) return null
        const want = step.items.map((x, i) => i)
        if (!right) want.push(want.shift())
        const bad = S.slots.findIndex((v, i) => v >= 0 && v !== want[i])
        if (bad >= 0) return ctx.area.querySelector('[data-slot="' + bad + '"]')
        const free = S.slots.indexOf(-1)
        if (free < 0) return null
        return ctx.area.querySelector('[data-bot="opt"][data-v="' + want[free] + '"]')
      },
      destroy() { S.done = true },
    }
  },
})
