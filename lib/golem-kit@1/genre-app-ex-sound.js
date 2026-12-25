// Sound and letter exercises of the game-like app engine (genre-app): letters (find the letter of the
// resident's sound in the word), where (start, middle or end) and hear (yes or no). Answered by one tap.
import { register } from './genre-app-steps.js'
import { esc } from './genre-app-art-places.js'
import { picHtml, icon } from './genre-app-art-items.js'
import { sayerFor, whenVoices } from './genre-app-speech.js'

const low = (s) => String(s || '').toLowerCase()

function headHtml(ctx, step) {
  const who = step.who ? ctx.A.who(step.who) : null
  const face = who ? '<button type="button" class="ga-resident" data-ga="voice" aria-label="' + esc(who.name) + '"><span class="ga-avatar">' + ctx.A.face(who, 'happy') + '</span><b>' + esc(who.label || upperOf(ctx, step.letter)) + '</b>' + icon('sound') + '</button>' : ''
  return '<div class="ga-letterbox">' + (step.pic ? '<div class="ga-qpic">' + picHtml(step.pic) + '</div>' : '') + face
}
const upperOf = (ctx, s) => { try { return String(s).toLocaleUpperCase(ctx.lang) } catch (_) { return String(s).toUpperCase() } }
function wireVoice(ctx, step) {
  const b = ctx.area.querySelector('[data-ga="voice"]')
  const who = step.who ? ctx.A.who(step.who) : null
  // the resident's sound, then the word itself in its own language when the device has such a voice (asked at the
  // tap: the voices may come after the step was drawn)
  const sayNow = () => (step.word ? sayerFor(ctx.A, step.word) : null)
  if (b && who) b.addEventListener('click', () => { ctx.sound.voice(who.voice || 'hiss-high'); const say = sayNow(); if (say) setTimeout(() => say(step.word), 480) })
  // the big word says itself on a tap, and once when the step opens (a child who cannot read yet hears it)
  const wire = (w, say, delay) => {
    w.addEventListener('click', () => say(step.word))
    if (!ctx.fast) setTimeout(() => { if (w.isConnected) say(step.word) }, delay)
  }
  const w = ctx.area.querySelector('[data-ga="sayword"]')
  const say = sayNow()
  if (w && say) return wire(w, say, 450)
  // no voices yet: the plain word becomes the speaker button when they come, if the step is still open
  const plain = ctx.area.querySelector('p.ga-bigword')
  if (!plain || !step.word) return
  const stop = whenVoices(() => {
    const late = sayNow()
    if (!late || !plain.isConnected) return
    const btn = document.createElement('div')
    btn.innerHTML = bigWordHtml(ctx, step)
    const nb = btn.firstElementChild
    if (!nb || nb.tagName !== 'BUTTON') return
    plain.replaceWith(nb)
    wire(nb, late, 120)
  })
  setTimeout(stop, 8000)
}
/** The big word of where and hear: a button with a speaker when the device can say it in its language. */
function bigWordHtml(ctx, step) {
  const text = esc(upperOf(ctx, step.word))
  if (!sayerFor(ctx.A, step.word)) return '<p class="ga-bigword">' + text + '</p>'
  return '<button type="button" class="ga-bigword ga-sayword" data-ga="sayword" aria-label="' + esc(ctx.t('sayWord')) + '">' + text + icon('sound') + '</button>'
}
function choiceButtons(ctx, labels) {
  return '<div class="ga-cards ga-sound-opts">' + labels.map((l, i) => '<button type="button" class="ga-card" data-bot="opt" data-key data-i="' + i + '"><kbd class="ga-key">' + (i + 1) + '</kbd><span class="ga-card-t">' + esc(l) + '</span><span class="ga-mark"></span></button>').join('') + '</div>'
}
function oneTap(ctx, step, btns, rightIdx, rightText) {
  let done = false
  btns.forEach((b, i) => b.addEventListener('click', () => {
    if (done) return
    done = true
    ctx.sound.pop()
    btns.forEach((x, k) => { x.disabled = true; if (k === rightIdx) { x.classList.add('is-ok'); x.querySelector('.ga-mark') && (x.querySelector('.ga-mark').innerHTML = icon('check')) } else if (k === i) { x.classList.add('is-bad'); x.querySelector('.ga-mark') && (x.querySelector('.ga-mark').innerHTML = icon('cross')) } })
    ctx.finish(i === rightIdx, { right: { text: rightText }, why: step.why, el: btns[rightIdx] })
  }))
  return {
    check() {},
    next: (right) => (done ? null : btns[right ? rightIdx : (rightIdx + 1) % btns.length]),
    destroy() { done = true },
  }
}

register('letters', {
  make(ctx, step) {
    const chars = [...upperOf(ctx, step.word)]
    ctx.area.innerHTML = headHtml(ctx, step) + '<div class="ga-word">' + chars.map((c, i) => (c === ' ' ? '<i class="ga-slot-gap"></i>' : '<button type="button" class="ga-tilekey" data-bot="opt" data-key data-i="' + i + '">' + esc(c) + '</button>')).join('') + '</div></div>'
    wireVoice(ctx, step)
    const btns = [...ctx.area.querySelectorAll('[data-bot="opt"]')]
    const want = low(step.letter)
    const rightIdx = btns.findIndex((b) => low(b.textContent) === want)
    let done = false
    btns.forEach((b) => b.addEventListener('click', () => {
      if (done) return
      done = true
      const ok = low(b.textContent) === want
      btns.forEach((x) => { x.disabled = true; if (low(x.textContent) === want) x.classList.add('is-ok'); else if (x === b) x.classList.add('is-bad') })
      ctx.sound.pop()
      ctx.finish(ok, { right: { text: upperOf(ctx, step.letter) }, why: step.why, el: btns[rightIdx] })
    }))
    return {
      check() {},
      next: (right) => (done ? null : btns[right ? rightIdx : btns.findIndex((b) => low(b.textContent) !== want)] || btns[rightIdx]),
      destroy() { done = true },
    }
  },
})

register('where', {
  make(ctx, step) {
    const keys = ['start', 'mid', 'end']
    ctx.area.innerHTML = headHtml(ctx, step) + bigWordHtml(ctx, step) + '</div>' + choiceButtons(ctx, keys.map((k) => ctx.t('pos' + k.charAt(0).toUpperCase() + k.slice(1))))
    wireVoice(ctx, step)
    const idx = Math.max(0, keys.indexOf(step.pos))
    return oneTap(ctx, step, [...ctx.area.querySelectorAll('[data-bot="opt"]')], idx, ctx.t('pos' + keys[idx].charAt(0).toUpperCase() + keys[idx].slice(1)))
  },
})

register('hear', {
  make(ctx, step) {
    ctx.area.innerHTML = headHtml(ctx, step) + bigWordHtml(ctx, step) + '</div>' +
      '<div class="ga-yesno"><button type="button" class="ga-card ga-yes" data-bot="opt" data-key>' + icon('check') + '<span>' + esc(ctx.t('yes')) + '</span><span class="ga-mark"></span></button>' +
      '<button type="button" class="ga-card ga-no" data-bot="opt" data-key>' + icon('cross') + '<span>' + esc(ctx.t('no')) + '</span><span class="ga-mark"></span></button></div>'
    wireVoice(ctx, step)
    const r = step.a ? 0 : 1
    return oneTap(ctx, step, [...ctx.area.querySelectorAll('[data-bot="opt"]')], r, r ? ctx.t('no') : ctx.t('yes'))
  },
})
