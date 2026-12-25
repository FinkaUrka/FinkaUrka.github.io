// Matching exercises of the game-like app engine (genre-app): pairs (two columns) and sort (guests to the
// houses of residents, by tap or by drag). Input is locked during the fly and blink animations and the
// current guest index is checked on every tap (the app-kit 'group' crash, section 17).
import { register, shuffled } from './genre-app-steps.js'
import { esc, houseSvg } from './genre-app-art-places.js'
import { picHtml } from './genre-app-art-items.js'
import { chapterFill } from './genre-app-look.js'


// ---------- pairs ----------

register('pairs', {
  make(ctx, step) {
    const left = shuffled(ctx.rng, step.pairs.map((p, i) => i)), right = shuffled(ctx.rng, step.pairs.map((p, i) => i))
    const S = { sel: null, done: 0, mistakes: 0, busy: false, over: false, tried: false }
    const card = (side, i) => '<button type="button" class="ga-card" data-bot="pair" data-side="' + side + '" data-p="' + i + '">' + esc(ctx.A.text(step.pairs[i][side === 'l' ? 0 : 1])) + '</button>'
    ctx.area.innerHTML = '<div class="ga-pairs">' + left.map((l, k) => card('l', l) + card('r', right[k])).join('') + '</div>'
    const all = [...ctx.area.querySelectorAll('[data-bot="pair"]')]
    const end = () => {
      S.over = true
      ctx.finish(S.mistakes === 0, { right: S.mistakes ? { text: step.pairs.map((p) => p[0] + ' = ' + p[1]).join('; ') } : null, why: step.why })
    }
    const tap = (b) => {
      if (S.over || S.busy || b.classList.contains('is-done')) return
      if (!S.sel || S.sel.getAttribute('data-side') === b.getAttribute('data-side')) {
        all.forEach((x) => x.classList.toggle('is-sel', x === b)); S.sel = b; ctx.sound.pop(); return
      }
      const a = S.sel
      S.sel = null; S.busy = true
      all.forEach((x) => x.classList.remove('is-sel'))
      if (a.getAttribute('data-p') === b.getAttribute('data-p')) {
        a.classList.add('is-ok'); b.classList.add('is-ok'); ctx.sound.ok(1)
        setTimeout(() => { a.classList.add('is-done'); b.classList.add('is-done'); a.disabled = b.disabled = true; S.busy = false; if (++S.done === step.pairs.length) end() }, ctx.fast ? 0 : 200)
      } else {
        S.mistakes = 1; ctx.sound.bad()
        a.classList.add('is-blink'); b.classList.add('is-blink')
        setTimeout(() => { a.classList.remove('is-blink'); b.classList.remove('is-blink'); S.busy = false }, ctx.fast ? 0 : 300)
      }
    }
    all.forEach((b) => b.addEventListener('click', () => tap(b)))
    const find = (side, p) => ctx.area.querySelector('[data-side="' + side + '"][data-p="' + p + '"]')
    return {
      check() {},
      next(right) {
        if (S.over || S.busy) return null
        if (!right && !S.tried && step.pairs.length > 1) {
          if (!S.sel) return find('l', 0)
          S.tried = true
          return find('r', S.sel.getAttribute('data-p') === '0' ? 1 : 0)
        }
        if (S.sel) return find(S.sel.getAttribute('data-side') === 'l' ? 'r' : 'l', S.sel.getAttribute('data-p'))
        const open = all.find((b) => !b.classList.contains('is-done') && !b.classList.contains('is-ok') && b.getAttribute('data-side') === 'l')
        return open || null
      },
      destroy() { S.over = true },
    }
  },
})

// ---------- sort ----------

function yardHtml(ctx, step) {
  const th = ctx.A.theme
  const homes = step.groups.map((g, i) => {
    const who = g.who ? ctx.A.who(g.who) : null
    const wall = chapterFill(th.chapters[i % th.chapters.length].color, th.look)
    return '<button type="button" class="ga-home-btn" data-bot="home" data-g="' + i + '" aria-label="' + esc(g.label) + '">' + houseSvg({ wall, who: who ? ctx.A.char(who, 'happy') : '', label: g.label.toUpperCase().slice(0, 4) }) + '<span class="ga-chip"></span></button>'
  }).join('')
  return '<div class="ga-yard">' + ctx.A.scene(0, 'ga-yard-bg') + homes + '</div><div class="ga-guest-zone" data-ga="zone"></div><div class="ga-dots" data-ga="dots">' + step.items.map(() => '<i></i>').join('') + '</div>'
}
function guestHtml(ctx, it) {
  return '<button type="button" class="ga-card ga-guest" data-bot="guest">' + (it.pic ? '<span class="ga-card-pic">' + picHtml(it.pic) + '</span>' : '') + '<span>' + esc(ctx.A.text(it.text)) + '</span></button>'
}
function homeSay(ctx, step, gi, yes, b) {
  const g = step.groups[gi]
  const who = g.who ? ctx.A.who(g.who) : null
  const chip = b.querySelector('.ga-chip')
  chip.textContent = who ? (yes ? who.yes || ctx.t('right') : who.no || ctx.t('tryAgain')) : yes ? ctx.t('right') : ctx.t('tryAgain')
  b.classList.remove('is-yes', 'is-no'); void b.offsetWidth
  b.classList.add(yes ? 'is-yes' : 'is-no')
  if (who && who.voice) ctx.sound.voice(who.voice)
  setTimeout(() => b.classList.remove('is-yes', 'is-no'), 1100)
}
function dragGuest(card, onDrop) {
  let start = null
  card.addEventListener('pointerdown', (e) => { start = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false }; try { card.setPointerCapture(e.pointerId) } catch (_) { /* fine */ } })
  card.addEventListener('pointermove', (e) => {
    if (!start || e.pointerId !== start.id) return
    const dx = e.clientX - start.x, dy = e.clientY - start.y
    if (!start.moved && Math.hypot(dx, dy) < 8) return
    start.moved = true
    card.classList.add('is-drag'); card.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(1.04)'
  })
  const up = (e) => {
    if (!start) return
    const moved = start.moved
    start = null
    card.classList.remove('is-drag'); card.style.transform = ''
    if (!moved) return
    card.style.pointerEvents = 'none'
    const hit = document.elementFromPoint(e.clientX, e.clientY)
    card.style.pointerEvents = ''
    const home = hit && hit.closest('[data-bot="home"]')
    if (home) onDrop(home)
    card.dataset.dragged = '1'
  }
  card.addEventListener('pointerup', up)
  card.addEventListener('pointercancel', () => { start = null; card.classList.remove('is-drag'); card.style.transform = '' })
}
// Who lives where, for the answer sheet after a mistake: "[С]: санки, сова; [Ш]: шуба".
function sortedText(ctx, step) {
  return step.groups.map((g) => g.label + ': ' + step.items.filter((it) => it.group === g.key).map((it) => ctx.A.text(it.text)).join(', ')).join('; ')
}
register('sort', {
  make(ctx, step) {
    ctx.area.innerHTML = yardHtml(ctx, step)
    const homes = [...ctx.area.querySelectorAll('[data-bot="home"]')]
    const S = { i: 0, mistakes: 0, busy: false, over: false, picked: false, tried: false }
    const zone = ctx.area.querySelector('[data-ga="zone"]')
    const dots = () => ctx.area.querySelectorAll('[data-ga="dots"] i').forEach((d, k) => { d.className = k < S.i ? 'is-done' : k === S.i ? 'is-now' : '' })
    const show = () => {
      dots()
      if (S.i >= step.items.length) { S.over = true; zone.innerHTML = ''; return ctx.finish(S.mistakes === 0, { right: S.mistakes ? { text: sortedText(ctx, step) } : null, why: step.why }) }
      zone.innerHTML = guestHtml(ctx, step.items[S.i])
      const card = zone.firstChild
      card.addEventListener('click', () => { if (card.dataset.dragged) { delete card.dataset.dragged; return } S.picked = true; card.classList.add('is-sel'); ctx.sound.pop() })
      dragGuest(card, (h) => drop(h))
      return null
    }
    const drop = (h) => {
      const it = step.items[S.i]
      if (S.over || S.busy || !it) return
      const gi = +h.getAttribute('data-g')
      const yes = step.groups[gi] && step.groups[gi].key === it.group
      homeSay(ctx, step, gi, yes, h)
      const card = zone.firstChild
      if (!yes) { S.mistakes++; ctx.sound.bad(); if (card) { card.classList.remove('ga-guest'); void card.offsetWidth; card.classList.add('ga-guest', 'is-bad'); setTimeout(() => card.classList.remove('is-bad', 'is-sel'), 340) } return }
      S.busy = true; ctx.sound.ok(1)
      if (card) { const r = h.getBoundingClientRect(), c = card.getBoundingClientRect(); card.classList.add('is-fly'); card.style.transform = 'translate(' + (r.left + r.width / 2 - c.left - c.width / 2) + 'px,' + (r.top + r.height / 2 - c.top - c.height / 2) + 'px) scale(.3)'; card.style.opacity = '0' }
      setTimeout(() => { S.busy = false; S.i++; show() }, ctx.fast ? 10 : 380)
    }
    homes.forEach((h) => h.addEventListener('click', () => drop(h)))
    show()
    return {
      check() {},
      next(right) {
        const it = step.items[S.i]
        if (S.over || S.busy || !it) return null
        const gi = step.groups.findIndex((g) => g.key === it.group)
        if (!right && !S.tried) { S.tried = true; return homes[(gi + 1) % homes.length] }
        return homes[gi]
      },
      destroy() { S.over = true },
    }
  },
})
