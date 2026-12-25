// Windows of the game-like app engine (genre-app): the answer sheet, the toast line, the speech bubble,
// buttons, the confirm dialog, confetti and typed text. No other file builds windows (section 14).
import { esc } from './genre-app-art-places.js'
import { icon } from './genre-app-art-items.js'

/** Element from tag, class and inner HTML (the HTML must already be escaped). */
export function el(tag, cls, html) {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (html != null) e.innerHTML = html
  return e
}
/** HTML of a big button. tone: main | ok | bad | ghost | ''. */
export function button(label, o) {
  const p = o || {}
  const cls = 'ga-btn' + (p.tone ? ' is-' + p.tone : '') + (p.wide ? ' is-wide' : '') + (p.cls ? ' ' + p.cls : '')
  return '<button type="button" class="' + cls + '"' + (p.bot ? ' data-bot="' + p.bot + '"' : '') + (p.off ? ' disabled' : '') + '>' +
    (p.icon ? icon(p.icon) : '') + '<span>' + esc(label) + '</span></button>'
}
/** Bubble HTML: optional speaker row (portrait and name), text, tail side. */
export function bubble(o) {
  const p = o || {}
  const who = p.name ? '<div class="ga-who">' + (p.face ? '<span class="ga-avatar">' + p.face + '</span>' : '') + '<span>' + esc(p.name) + '</span></div>' : ''
  return '<div class="ga-bubble' + (p.tail ? ' tail-' + p.tail : '') + (p.cls ? ' ' + p.cls : '') + '"' + (p.style ? ' style="' + p.style + '"' : '') + '>' + who +
    '<p class="ga-say">' + (p.html != null ? p.html : esc(p.text)) + '</p></div>'
}

/** Bottom answer sheet inside host. open() returns a promise resolved when its button is pressed. */
export function makeSheet(host) {
  const box = el('div', 'ga-sheet')
  box.setAttribute('aria-live', 'polite')
  box.setAttribute('role', 'status')
  host.appendChild(box)
  let done = null
  const api = {
    el: box,
    get isOpen() { return box.classList.contains('is-open') },
    open(o) {
      const p = o || {}
      const tone = p.tone || 'info'
      const mark = tone === 'ok' ? icon('check') : tone === 'bad' ? icon('cross') : icon('bulb')
      box.className = 'ga-sheet tone-' + tone
      box.innerHTML = '<div class="ga-sheet-in"><span class="ga-sheet-mark">' + mark + '</span><h3>' + esc(p.title) + '</h3>' +
        '<div class="ga-sheet-body">' + (p.body || '') + '</div>' + button(p.button || 'OK', { tone: tone === 'bad' ? 'bad' : tone === 'ok' ? 'ok' : 'main', bot: 'sheet', wide: true }) + '</div>'
      const btn = box.querySelector('[data-bot="sheet"]')
      return new Promise((resolve) => {
        done = resolve
        let used = false
        btn.addEventListener('click', () => { if (used) return; used = true; api.close(); resolve(true) })
        requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add('is-open')))
      })
    },
    close() { box.classList.remove('is-open'); done = null },
    height() { return box.getBoundingClientRect().height },
    destroy() { done = null; box.remove() },
  }
  return api
}

/** Short line at the top of host ("5 in a row!", "+ Kindness"). */
export function toast(host, text) {
  const t = el('div', 'ga-toast', esc(text))
  host.appendChild(t)
  requestAnimationFrame(() => t.classList.add('is-on'))
  setTimeout(() => t.remove(), 1700)
}

/** Confirm dialog over host; resolves true or false. */
export function confirmBox(host, o) {
  return new Promise((resolve) => {
    const m = el('div', 'ga-modal')
    m.innerHTML = '<div class="ga-sheet tone-info is-open" role="dialog" aria-modal="true"><div class="ga-sheet-in"><span class="ga-sheet-mark">' + icon('settings') + '</span><h3>' + esc(o.title) + '</h3>' +
      '<div class="ga-sheet-body"><p>' + esc(o.body || '') + '</p></div>' + button(o.yes, { tone: 'bad', bot: 'confirm-yes', wide: true }) + button(o.no, { tone: 'ghost', bot: 'confirm-no', wide: true }) + '</div></div>'
    const end = (v) => { m.remove(); resolve(v) }
    m.querySelector('[data-bot="confirm-yes"]').addEventListener('click', () => end(true))
    m.querySelector('[data-bot="confirm-no"]').addEventListener('click', () => end(false))
    m.addEventListener('click', (e) => { if (e.target === m) end(false) })
    host.appendChild(m)
  })
}

/** Menu over host: items [{ label, bot, tone, icon }]; resolves with the bot id of the pressed item or ''. */
export function menuBox(host, o) {
  return new Promise((resolve) => {
    const m = el('div', 'ga-modal')
    m.innerHTML = '<div class="ga-sheet tone-info is-open" role="dialog" aria-modal="true"><div class="ga-sheet-in"><span class="ga-sheet-mark">' + icon(o.icon || 'settings') + '</span><h3>' + esc(o.title) + '</h3>' +
      '<div class="ga-sheet-body ga-menu">' + o.items.map((x) => button(x.label, { tone: x.tone || 'ghost', bot: x.bot, wide: true, icon: x.icon })).join('') + '</div></div></div>'
    const end = (v) => { m.remove(); resolve(v) }
    o.items.forEach((x) => m.querySelector('[data-bot="' + x.bot + '"]').addEventListener('click', () => end(x.bot)))
    m.addEventListener('click', (e) => { if (e.target === m) end('') })
    host.appendChild(m)
  })
}

/** Confetti over host for about a second; a tap removes it. Calm themes pass n = 0. */
export function confetti(host, colors, n) {
  if (!n || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)) return
  const box = el('div', 'ga-confetti')
  let html = ''
  for (let i = 0; i < n; i++) {
    const c = colors[i % colors.length]
    html += '<i style="left:' + (Math.random() * 100).toFixed(1) + '%;background:' + c + ';--dx:' + ((Math.random() - 0.5) * 120).toFixed(0) + 'px;--rot:' + ((Math.random() - 0.5) * 900).toFixed(0) + 'deg;animation-delay:' + (Math.random() * 0.35).toFixed(2) + 's"></i>'
  }
  box.innerHTML = html
  host.appendChild(box)
  const kill = () => box.remove()
  box.addEventListener('pointerdown', kill)
  setTimeout(kill, 1700)
}

/** Type text into node at ms per letter; skip() shows all at once. onTick is called every 3 letters. */
export function typeText(node, text, ms, onTick) {
  const s = String(text || '')
  let i = 0, timer = 0, finished = false, resolveFn = null
  const done = new Promise((r) => { resolveFn = r })
  const finish = () => {
    if (finished) return
    finished = true
    clearInterval(timer)
    node.textContent = s
    resolveFn()
  }
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!ms || reduce || s.length < 2) finish()
  else {
    node.textContent = ''
    timer = setInterval(() => {
      i = Math.min(s.length, i + 1)
      node.textContent = s.slice(0, i)
      if (onTick && i % 3 === 0 && s[i - 1] !== ' ') onTick()
      if (i >= s.length) finish()
    }, ms)
  }
  return { done, skip: finish, get finished() { return finished } }
}

/** Fly a small label (trait, item) from a point up and away. */
export function flyLabel(host, html, x, y) {
  const f = el('div', 'ga-fly', html)
  f.style.left = x + 'px'
  f.style.top = y + 'px'
  host.appendChild(f)
  setTimeout(() => f.remove(), 1300)
}
