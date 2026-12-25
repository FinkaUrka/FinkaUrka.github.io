// Golem.ui of the open kit: games and tools made of screens, without a Phaser scene (shop, clicker, quiz, cards, upgrades, stand).
//   const ui = Golem.ui({ title, place: 'кухня', top: { gold: { icon: 'монета' } }, tabs: [{ id, label, icon }], onTab(id) { ... } })
// Every call adds a block to the page and returns ui (or the element, where it says so). ui.clear() empties the page.
import { el, hex, css, skin, icon, toast } from './open-hud.js'
import { canvas, pictureOf, aspectOf } from './open-art.js'
import { SCENES, isInside, groundShare, paintBack, paintFar, paintGround, paintFurniture } from './open-places.js'
import { placeOf, placeIds } from './open-words.js'
import { gap } from './open-cast.js'

const root = globalThis, doc = root.document
const RARITY = { common: '#9aa7b5', rare: '#3b8bff', epic: '#a44bff', legend: '#ffb020', myth: '#ff3b4a' }
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms))
const frame = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))

/** A whole place on one canvas: the backdrop of screens and cards. */
export async function paintPlace(cv, id) {
  const W = cv.width, H = cv.height, x = cv.getContext('2d'), S = SCENES[id], m = Math.min(W, H), gy = Math.round(H * groundShare(id, W, H))
  const put = async (word, cx, bottom, h) => { const img = await pictureOf(word); if (img) { const a = aspectOf(word), hh = a > 1 ? h / a : h; x.drawImage(img, cx - (hh * a) / 2, bottom - hh, hh * a, hh) } }
  paintBack(x, W, H, id, gy)
  if (!S.wall) { const fh = gy * 0.62; x.save(); x.translate(0, gy - fh); paintFar(x, W, fh, id, 0); paintFar(x, W, fh, id, 1); x.restore() }
  const items = isInside(id) ? paintFurniture(x, W, gy, id) : []
  for (const q of items) await put(q[0], q[1], q[2], q[3])
  x.save(); x.translate(0, gy); paintGround(x, W, H - gy, id); x.restore()
  for (const [word, sx, sh, base] of S.props || []) await put(word, sx * W, base === 'c' ? (items.top || gy) + 3 : base ? base * gy + (sh * m) / 2 : gy + m * 0.014, sh * m)
  return cv
}

export function makeUi(o) {
  o = o || {}
  const s = css(), page = el('div', 'gk-ui', doc.body), bg = el('div', 'gk-bg', page), place = o.place ? placeOf(o.place) : null
  bg.style.background = 'linear-gradient(180deg,' + s.sky + ',' + s.horizon + ')'
  if (o.place && !place) gap('place', o.place, 'A plain sky is shown. Places: ' + placeIds().join(', ') + '.')
  let unplace = null
  if (place) {
    const draw = () => { const k = Math.min(1.5, root.devicePixelRatio || 1), c = canvas(root.innerWidth * k, root.innerHeight * k); const n = ++turn; paintPlace(c, place).then(() => { if (n !== turn) return; bg.textContent = ''; bg.appendChild(c) }).catch((e) => console.warn('[golem-kit] ui place', e)) }
    let t = 0, turn = 0
    const again = () => { clearTimeout(t); t = setTimeout(draw, 160) }
    draw(); root.addEventListener('resize', again); unplace = () => { clearTimeout(t); turn++; root.removeEventListener('resize', again) }
  }
  const top = el('div', 'gk-top', page), h1 = el('h1', '', top, o.title || ''), body = el('div', 'gk-body', page), tabs = o.tabs ? el('div', 'gk-tabs', page) : null, wallet = {}
  for (const k of Object.keys(o.top || {})) { const c = el('div', 'gk-chip', top); c.appendChild(icon(o.top[k].icon || k, { size: 40 })); wallet[k] = el('span', '', c, '0') }
  let cur = null, host = body
  const live = new Set()

  // item: { name, sub, icon, price, coin, rarity, tag, off }
  const card = (to, it, on) => {
    const c = el('button', 'gk-card', to)
    c.type = 'button'; c.item = it
    if (it.icon || !it.name) c.appendChild(icon(it.icon || 'звезда', { size: 96 }))
    if (it.name) el('b', '', c, it.name)
    if (it.sub) el('small', '', c, it.sub)
    if (it.price != null) { const pr = el('span', 'gk-pr', c); pr.appendChild(icon(it.coin || 'монета', { size: 20 })); pr.appendChild(doc.createTextNode(String(it.price))) }
    if (it.tag) el('span', 'gk-tag', c, it.tag)
    const col = RARITY[it.rarity] || it.color
    if (col) { el('i', 'gk-rar', c).style.background = hex(col); if (RARITY[it.rarity]) c.style.borderColor = col }
    if (it.off) c.disabled = true
    // mark('good' | 'bad' | 'pick' | null): the answer of a quiz, the chosen one.
    c.mark = (m) => { c.classList.remove('good', 'bad', 'pick'); if (m) c.classList.add(m); return c }
    if (on) c.addEventListener('click', () => on(it, c))
    return c
  }
  const btn = (to, label, cls) => { const b = el('button', 'golem-btn ' + (cls || ''), to, label); b.type = 'button'; return b }
  const over = (title) => { const ov = el('div', 'gk-over', doc.body); if (title) el('div', 'gk-h', ov, title); return ov }
  const ui = {
    el: page, body,
    set(v) { for (const k of Object.keys(v)) if (wallet[k]) wallet[k].textContent = String(v[k]); return ui },
    title(t) { h1.textContent = t; return ui },
    clear() { host.textContent = ''; if (host === body) live.clear(); return ui },
    head(t) { el('div', 'gk-h', host, t); return ui },
    text(t) { const d = el('div', 'gk-text', host, t); d.set = (v) => { d.textContent = v }; return d },
    /** panel(() => { ui.head(...); ui.slider(...) }): a card around the blocks made inside. */
    panel(fill) { const was = host, p = el('div', 'gk-panel', host); host = p; try { fill(p) } finally { host = was } return p },
    /** cards(list, { cols, onPick(item, card) }) -> the cards; card.mark('good' | 'bad' | 'pick'). */
    cards(list, q) { q = q || {}; const g = el('div', 'gk-cards', host), n = q.cols || Math.min(4, Math.max(2, list.length)); g.style.gridTemplateColumns = 'repeat(' + (root.innerWidth < 560 ? Math.min(n, n === 4 ? 2 : 3) : n) + ',minmax(0,1fr))'; return list.map((it) => card(g, it, q.onPick)) },
    stats(list) { const r = el('div', 'gk-row', host), out = {}; list.forEach(([k, v]) => { const d = el('div', 'gk-stat', r, k), b = el('b', '', d, String(v)); out[k] = (t) => { b.textContent = String(t) } }); return out },
    /** button(text, fn, { off }) -> the button. */
    button(label, on, q) { const b = btn(host, label, 'gk-btn'); if (q && (q.off || q.disabled)) b.disabled = true; b.addEventListener('click', on); return b },
    /** slider(label, { min, max, step, value, unit }, fn(value)) -> { value, set(v) }. */
    slider(label, q, on) {
      const r = el('label', 'gk-range', host), val = (el('span', '', r, label), el('span', '', r)), i = el('input', '', r), show = () => { val.textContent = i.value + (q.unit ? ' ' + q.unit : '') }
      i.type = 'range'; i.min = q.min == null ? 0 : q.min; i.max = q.max == null ? 100 : q.max; i.step = q.step || 1; i.value = q.value == null ? i.min : q.value; show()
      i.addEventListener('input', () => { show(); if (on) on(+i.value) })
      return { el: r, get value() { return +i.value }, set(v) { i.value = v; show() } }
    },
    /** view(height, (x, w, h, t) => { ... }): your own live drawing inside the page, t in seconds. .icon(word) gives a picture to draw. */
    view(h, draw) {
      const c = el('canvas', '', host), k = Math.min(2, root.devicePixelRatio || 1), t0 = performance.now()
      c.style.cssText = 'display:block;width:100%;height:' + h + 'px;border-radius:' + skin().r + 'px;touch-action:none'
      live.add(c)
      const tick = () => {
        if (!live.has(c) || !c.isConnected) return
        const w = c.clientWidth
        if (c.width !== Math.round(w * k)) { c.width = Math.round(w * k); c.height = Math.round(h * k) }
        const x = c.getContext('2d'); x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, w, h)
        try { draw(x, w, h, (performance.now() - t0) / 1000) } catch (e) { live.delete(c); throw e }
        requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
      c.at = (e) => { const b = c.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top } }
      return c
    },
    icon: (w, size) => icon(w, { size: size || 64 }),
    tab(id) { cur = id; if (tabs) [...tabs.children].forEach((b) => b.classList.toggle('on', b.dataset.id === String(id))); host = body; ui.clear(); body.scrollTop = 0; if (o.onTab) o.onTab(id, ui); return ui },
    toast(text, ms) { toast(text, ms); return ui },
    /** Case roulette: resolves with the winning item when the strip stops. */
    async roulette(items, win, q) {
      q = q || {}; items = items && items.length ? items : [win || {}]; win = win || items[(Math.random() * items.length) | 0]
      const ov = over(q.title), w = el('div', 'gk-strip-w', ov), strip = el('div', 'gk-strip', w), N = 44, at = 38, ms = q.ms || 4200
      el('div', 'gk-mark', w)
      for (let i = 0; i < N; i++) card(strip, i === at ? win : items[(Math.random() * items.length) | 0])
      await frame()
      strip.style.transition = 'transform ' + ms + 'ms cubic-bezier(.08,.72,.1,1)'; strip.style.transform = 'translateX(' + -(at * 128 + 60 + (Math.random() * 80 - 40) - w.clientWidth / 2) + 'px)'
      await wait(ms + 250)
      const big = el('div', '', ov); big.style.width = '190px'; card(big, win)
      return new Promise((ok) => btn(ov, q.button || 'OK').addEventListener('click', () => { ov.remove(); ok(win) }))
    },
    /** Upgrade dial: { chance: 0..1, win, yes, no } -> true or false when the needle stops. */
    async dial(q) {
      q = q || {}
      const ch = Math.max(0.01, Math.min(0.95, q.chance || 0.5)), win = q.win != null ? !!q.win : Math.random() < ch, ov = over(q.title), d = el('div', 'gk-dial', ov), em = el('em', '', d, Math.round(ch * 100) + '%'), spin = el('div', 'gk-spin', d)
      d.style.background = 'conic-gradient(' + s.a + ' 0 ' + ch * 360 + 'deg,#3a3560 ' + ch * 360 + 'deg 360deg)'; el('div', 'gk-needle', spin)
      const ang = 1800 + (win ? ch * 360 * (0.06 + Math.random() * 0.88) : ch * 360 + (1 - ch) * 360 * (0.06 + Math.random() * 0.88))
      await frame()
      spin.style.transition = 'transform 3400ms cubic-bezier(.1,.7,.1,1)'; spin.style.transform = 'rotate(' + ang + 'deg)'
      await wait(3550)
      em.textContent = win ? q.yes || '✓' : q.no || '✕'; em.style.color = win ? '#5dff9a' : '#ff6a6a'
      await wait(1000); ov.remove()
      return win
    },
    /** modal({ title, text, icon, buttons: ['Да', 'Нет'] }) -> the text of the pressed button. */
    modal(q) {
      q = q || {}
      return new Promise((ok) => {
        const ov = over(), c = el('div', 'gk-modal', ov)
        if (q.icon) c.appendChild(icon(q.icon, { size: 120 }))
        if (q.title) el('div', 'gk-h', c, q.title)
        if (q.text) el('div', 'gk-text', c, q.text)
        ;(q.buttons || ['OK']).forEach((t) => btn(c, t, 'gk-btn').addEventListener('click', () => { ov.remove(); ok(t) }))
      })
    },
    remove() { live.clear(); if (unplace) unplace(); page.remove() },
    state: () => ({ tab: cur, cards: body.querySelectorAll('.gk-card').length, buttons: body.querySelectorAll('button').length }),
  }
  for (const t of o.tabs || []) { const b = el('button', 'gk-tab', tabs); b.type = 'button'; b.dataset.id = t.id; b.appendChild(icon(t.icon || 'звезда', { size: 34 })); el('span', '', b, t.label); b.addEventListener('click', () => ui.tab(t.id)) }
  if (o.tabs && o.tabs[0]) Promise.resolve().then(() => { if (cur == null) ui.tab(o.tabs[0].id) }) // after the constructor: onTab may use the game's own ui variable
  return ui
}
