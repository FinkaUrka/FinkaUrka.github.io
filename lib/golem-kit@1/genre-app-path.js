// Chapter path of the game-like app engine (genre-app): top bar with the day streak, chapter banners, snaking
// nodes with the hero at the current one, tabs Path and Album; on PC a chapter list and a hero card at the
// sides, on a phone lying down the hero card on the left (sections 7.2, 7.12, 7.13).
import { el, button, toast, menuBox, confirmBox } from './genre-app-ui.js'
import { esc, PLACE_KIT } from './genre-app-art-places.js'
import { picHtml, icon, streakIcon } from './genre-app-art-items.js'
import { chapterFill, edgeOf } from './genre-app-look.js'
import { nodeStates, currentIndex, streakOf, dayOf, starsTotal, emptySave } from './genre-app-run.js'
import { actorCls } from './genre-app-screens.js'
import { barsHtml, lifeBars } from './genre-app-screens2.js'

const SWAY = [0, -45, -70, -45, 0, 45, 70, 45]
const NODE_ICON = { talk: 'book', lesson: 'star', choice: 'fork', reward: 'gift', final: 'trophy', exam: 'medal', life: 'life' }

function nodeShape(kind) {
  if (kind === 'stamp') {
    let dots = ''
    for (let i = 0; i < 6; i++) dots += '<circle cx="' + (10 + i * 10.4) + '" cy="4" r="3.2"/><circle cx="' + (10 + i * 10.4) + '" cy="62" r="3.2"/>'
    for (let i = 0; i < 6; i++) dots += '<circle cx="4" cy="' + (8 + i * 10) + '" r="3.2"/><circle cx="68" cy="' + (8 + i * 10) + '" r="3.2"/>'
    const body = '<rect x="4" y="4" width="64" height="58" rx="6"/>'
    return { edge: '<g transform="translate(0 7)">' + body + '</g>', face: body, holes: '<g class="ga-nh">' + dots + '</g><g class="ga-nh" transform="translate(0 7)">' + dots + '</g>' }
  }
  if (kind === 'page') {
    const body = '<path d="M10 2h40l18 18v40a6 6 0 0 1-6 6H10a6 6 0 0 1-6-6V8a6 6 0 0 1 6-6Z"/>'
    return { edge: '<g transform="translate(0 7)">' + body + '</g>', face: body + '<path class="ga-nfold" d="M50 2v12a6 6 0 0 0 6 6h12Z"/>', holes: '' }
  }
  return { edge: '<ellipse cx="36" cy="40" rx="35" ry="31"/>', face: '<ellipse cx="36" cy="33" rx="35" ry="31"/>', holes: '' }
}
function nodeHtml(A, n, state, i) {
  const s = nodeShape(A.theme.nodes)
  const ico = n.kind === 'reward' && A.theme.rewards === 'page' ? 'page' : NODE_ICON[n.kind]
  const label = n.kind === 'lesson' ? A.t('lesson') + ' ' + (n.li + 1) : A.t(n.kind === 'exam' && n.course ? 'courseExam' : n.kind)
  return '<button type="button" class="ga-node is-' + state + '" data-i="' + i + '"' + (state === 'now' ? ' data-bot="node-now"' : '') + ' aria-label="' + esc(label) + '">' +
    '<svg viewBox="-2 -2 76 78" aria-hidden="true"><g class="ga-ne">' + s.edge + '</g><g class="ga-nf">' + s.face + '</g>' + s.holes + '</svg>' +
    '<span class="ga-node-ico">' + icon(state === 'done' && n.kind !== 'final' ? 'check' : ico) + '</span>' +
    (state === 'now' ? '<span class="ga-node-tip">' + esc(A.t('start')) + '</span>' : '') + '</button>'
}
function bannerHtml(A, ch) {
  const fill = chapterFill(ch.color, A.theme.look)
  const sub = (A.t('chapter', { n: ch.i + 1 }) + (ch.sub ? ' · ' + ch.sub : ''))
  return '<header class="ga-banner" style="--fill:' + fill + ';--edge:' + edgeOf(fill) + '"><div class="ga-banner-text"><p class="ga-kicker ga-nowrap">' + esc(sub) + '</p><h2>' + esc(ch.title) + '</h2></div>' +
    '<div class="ga-banner-art">' + A.scene(ch.i, 'ga-mini') + '<span class="ga-banner-pic">' + picHtml(ch.pic || ch.reward.pic) + '</span></div></header>'
}
function heroBesideHtml(A, ci, off) {
  const thread = A.theme.story.thread
  const tip = thread && thread.name ? ' title="' + esc(A.text(thread.name)) + '"' : ''
  return '<div class="ga-path-hero ' + (off > 0 ? 'is-left' : 'is-right') + '"><span class="ga-path-spot"></span>' + A.char(A.hero(ci), 'idle') +
    (thread && thread.pic ? '<span class="ga-thread"' + tip + '>' + picHtml(thread.pic) + '</span>' : '') + '</div>'
}

// ---------- scenery along the path ----------

const OUTDOOR = { forest: 'pine', meadow: 'tree', park: 'tree', yard: 'tree', street: 'house', city: 'house', kindergarten: 'balloon', night: 'pine' }
/** A small prop of the chapter place: a tree, a fir, a house or a balloon in the chapter colour. */
function propSvg(kind, fill, k) {
  const K = PLACE_KIT
  const leaf = K.mix(fill, '#8fd3a8', 0.55)
  const body = kind === 'pine' ? K.pine(0, 0, 1, K.shade(leaf, 0.12)) : kind === 'house' ? K.tinyHouse(0, 0, 1.6, K.tint(fill, 0.4), K.shade(fill, 0.25))
    : kind === 'balloon' ? K.balloon(-8, -42, K.shade(fill, 0.1)) + K.balloon(10, -50, ['#ffd166', '#86bdea', '#f29bb5'][k % 3]) : K.tree(0, 0, 0.9, leaf)
  return '<svg class="ga-deco-svg" viewBox="-34 -66 68 78" aria-hidden="true"><ellipse cx="0" cy="8" rx="26" ry="5" fill="#000" opacity=".07"/>' + body + '</svg>'
}
/** Pictures and props of a chapter, in turn, for the empty side of the path. */
function decoList(A, ch) {
  const pics = [ch.pic, ch.reward && ch.reward.pic].concat((ch.words || []).map((w) => w.pic)).filter(Boolean)
  const uniq = [...new Set(pics)].slice(0, 4)
  const prop = OUTDOOR[ch.place] || ''
  const out = []
  for (let i = 0; i < 4; i++) {
    if (prop && i % 2 === 0) out.push({ prop })
    else if (uniq.length) out.push({ pic: uniq[i % uniq.length] })
    else if (prop) out.push({ prop })
  }
  return out
}
function decoHtml(A, ch, item, side, k) {
  const fill = chapterFill(ch.color, A.theme.look)
  const inner = item.prop ? propSvg(item.prop, fill, k) : '<span class="ga-deco-pic" style="--fill:' + fill + '">' + picHtml(item.pic) + '</span>'
  return '<span class="ga-deco is-' + side + (item.prop ? ' is-prop' : '') + '" aria-hidden="true">' + inner + '</span>'
}

function pathHtml(A) {
  const states = nodeStates(A.nodes, A.save.done)
  const cur = currentIndex(A.nodes, A.save.done)
  let html = '', k = 0, lastCi = -1, decos = [], d = 0
  A.nodes.forEach((n, i) => {
    if (n.ci !== lastCi && n.kind !== 'final') {
      const ch = A.theme.chapters[n.ci]
      // each chapter is a section: its banner stays whole at the top while its stops scroll under it
      html += (lastCi >= 0 ? '</section>' : '') + '<section class="ga-chsec" data-ci="' + n.ci + '">' + bannerHtml(A, ch)
      lastCi = n.ci; k = 0; decos = decoList(A, ch); d = 0
    }
    const off = SWAY[k % SWAY.length] * (n.ci % 2 ? -1 : 1)
    // scenery on the empty side of every other stop, never next to the hero
    const near = i === cur || i === cur - 1 || i === cur + 1
    const deco = k % 2 === 1 && !near && decos.length && n.kind !== 'final' ? decoHtml(A, A.theme.chapters[n.ci], decos[d++ % decos.length], off > 0 ? 'l' : off < 0 ? 'r' : (d % 2 ? 'l' : 'r'), d) : ''
    html += '<div class="ga-node-row' + (i === cur ? ' is-now' : '') + '" style="--nx:' + off + 'px">' + deco + nodeHtml(A, n, states[i], i) + (i === cur ? heroBesideHtml(A, n.ci, off) : '') + '</div>'
    k++
  })
  return html + (lastCi >= 0 ? '</section>' : '')
}

/** The trail between the stops of each chapter: gold up to the current stop, dashed after it. */
function drawTrails(root) {
  root.querySelectorAll('.ga-chsec').forEach((sec) => {
    const old = sec.querySelector(':scope > .ga-trail')
    if (old) old.remove()
    const box = sec.getBoundingClientRect()
    if (!box.width) return
    const pts = [...sec.querySelectorAll('.ga-node')].map((b) => {
      const r = b.getBoundingClientRect()
      return { x: r.left + r.width / 2 - box.left, y: r.top + r.height * 0.46 - box.top, done: b.classList.contains('is-done'), now: b.classList.contains('is-now') }
    })
    if (pts.length < 2) return
    let gold = '', rest = ''
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], my = (a.y + b.y) / 2
      const seg = 'M' + a.x.toFixed(1) + ' ' + a.y.toFixed(1) + 'C' + a.x.toFixed(1) + ' ' + my.toFixed(1) + ' ' + b.x.toFixed(1) + ' ' + my.toFixed(1) + ' ' + b.x.toFixed(1) + ' ' + b.y.toFixed(1)
      if (a.done && (b.done || b.now)) gold += seg; else rest += seg
    }
    const svg = '<svg class="ga-trail" width="' + Math.round(box.width) + '" height="' + Math.round(box.height) + '" aria-hidden="true">' +
      '<path class="ga-trail-rest" d="' + rest + '"/><path class="ga-trail-gold" d="' + gold + '"/></svg>'
    sec.insertAdjacentHTML('afterbegin', svg)
  })
}

/** Week of the day streak (Monday first) for the path card and the album. */
export function weekHtml(A) {
  const days = A.t.list('days')
  const now = new Date()
  const shift = (now.getDay() + 6) % 7
  const set = new Set(A.save.days)
  let out = ''
  for (let i = 0; i < 7; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - shift + i, 12)
    const on = set.has(dayOf(d))
    out += '<li class="' + (on ? 'is-on' : '') + (i === shift ? ' is-today' : '') + '"><span>' + (on ? icon('check') : '') + '</span><small>' + esc(days[i] || '') + '</small></li>'
  }
  return '<ol class="ga-week">' + out + '</ol>'
}
function topHtml(A) {
  const streak = streakOf(A.save.days, dayOf())
  return '<div class="ga-top"><h1 class="ga-top-title">' + esc(A.theme.title) + '</h1>' +
    '<span class="ga-pill" title="' + esc(A.t('streakDays', { n: streak })) + '">' + streakIcon(A.theme.look) + streak + '</span>' +
    '<span class="ga-pill ga-pill-star">' + icon('star') + starsTotal(A.save) + '</span>' +
    '<button type="button" class="ga-iconbtn" data-ga="sound" aria-label="' + esc(A.t('sound')) + '">' + icon(A.sound.muted ? 'mute' : 'sound') + '</button>' +
    '<button type="button" class="ga-iconbtn" data-ga="settings" aria-label="' + esc(A.t('settings')) + '">' + icon('settings') + '</button></div>' + statusHtml(A)
}
/** Life bars and the class scoreboard under the top bar (only when the theme has them). */
function statusHtml(A) {
  const bars = A.theme.life ? barsHtml(A, lifeBars(A), true) : ''
  const board = A.klass ? A.klass.boardHtml() : ''
  return bars || board ? '<div class="ga-status">' + bars + board + '</div>' : ''
}
/** Bottom tabs Path and Album. */
export function tabsHtml(A, active) {
  const tab = (name, ico) => '<button type="button" class="ga-tab' + (active === name ? ' is-on' : '') + '" data-bot="tab-' + name + '">' + icon(ico) + '<span>' + esc(A.t(name)) + '</span></button>'
  return '<nav class="ga-tabs">' + tab('path', 'path') + tab('album', 'album') + '</nav>'
}
export function wireTabs(A, root) {
  root.querySelectorAll('.ga-tab').forEach((b) => b.addEventListener('click', () => {
    const name = b.getAttribute('data-bot').slice(4)
    if (name !== A.screenName) { A.sound.tap(); A.go(name) }
  }))
}
function sideLeft(A) {
  const list = A.theme.chapters.map((c) => {
    const ids = A.nodes.filter((n) => n.ci === c.i)
    const done = ids.filter((n) => A.save.done[n.id]).length
    return '<li style="--fill:' + chapterFill(c.color, A.theme.look) + '"><span class="ga-side-pic">' + picHtml(c.pic || c.reward.pic) + '</span><span class="ga-side-t">' + esc(c.title) + '<small>' + done + ' / ' + ids.length + '</small></span></li>'
  }).join('')
  return '<aside class="ga-pside ga-pside-l"><p class="ga-kicker">' + esc(A.t('path')) + '</p><ol class="ga-chlist">' + list + '</ol></aside>'
}
function sideRight(A) {
  const node = A.nodes[currentIndex(A.nodes, A.save.done)]
  const ci = node ? node.ci : 0
  const got = A.save.album.length
  return '<aside class="ga-pside ga-pside-r"><div class="ga-herocard" style="--fill:' + A.fill(ci) + '"><div class="ga-herocard-art">' + A.scene(ci) + '<div class="ga-actor' + actorCls(A.hero(ci)) + '">' + A.char(A.hero(ci), 'happy') + '</div></div>' +
    '<p class="ga-kicker">' + esc(A.t('goal')) + '</p><p class="ga-goal">' + esc(A.text(A.theme.story.goal)) + '</p></div>' +
    '<div class="ga-card-flat"><p class="ga-kicker">' + esc(A.t('week')) + '</p>' + weekHtml(A) + '</div>' +
    '<div class="ga-card-flat"><p class="ga-kicker">' + esc(A.theme.album.name) + '</p><p class="ga-cap">' + got + ' / ' + A.theme.chapters.length + '</p></div></aside>'
}

function onNode(A, i) {
  const n = A.nodes[i]
  const st = nodeStates(A.nodes, A.save.done)[i]
  if (st === 'locked') { A.sound.deny(); return toast(A.root, A.t('locked')) }
  A.sound.tap()
  if (st === 'done' && (n.kind === 'reward' || n.kind === 'choice')) return A.go('album')
  return A.open(n)
}
async function onSettings(A) {
  const v = await menuBox(A.root, { title: A.t('settings'), items: [{ label: A.t('sound'), bot: 'm-sound', icon: A.sound.muted ? 'mute' : 'sound' }, { label: A.t('restart'), bot: 'm-restart', icon: 'back' }, { label: A.t('cancel'), bot: 'm-close' }] })
  if (v === 'm-sound') { A.sound.toggle(); return A.go('path') }
  if (v !== 'm-restart') return null
  const yes = await confirmBox(A.root, { title: A.t('restart'), body: A.t('restartAsk'), yes: A.t('yes'), no: A.t('no') })
  if (!yes) return null
  A.commit(emptySave(A.save.sig))
  return A.go('home')
}

/**
 * Scroll the path so the current stop with the hero and its Start tip sits in the part of the box under the stuck
 * chapter banner: centred there when it fits, else its top (the hero's head) right under the banner. A plain
 * scrollIntoView centre put the head under the banner on a phone lying down (second fix 11.12.2026).
 */
export function scrollToNow(root) {
  const row = root.querySelector('.ga-node-row.is-now')
  const box = row && row.closest('.ga-scroll')
  if (!row || !box) return
  const ban = row.closest('.ga-chsec') && row.closest('.ga-chsec').querySelector('.ga-banner')
  const stick = ban ? (parseFloat(getComputedStyle(ban).top) || 0) + ban.offsetHeight + 6 : 0
  const b = box.getBoundingClientRect(), r = row.getBoundingClientRect()
  const top = r.top - b.top + box.scrollTop
  const free = box.clientHeight - stick
  const want = top - stick - Math.max(0, (free - r.height) / 2)
  box.scrollTop = Math.max(0, Math.min(want, box.scrollHeight - box.clientHeight))
}

export function pathScreen(A) {
  const root = el('div', 'ga-screen ga-path ga-nodes-' + A.theme.nodes)
  root.innerHTML = topHtml(A) + '<div class="ga-path-main">' + sideLeft(A) + '<div class="ga-scroll ga-path-scroll"><div class="ga-path-col">' + pathHtml(A) + '</div></div>' + sideRight(A) + '</div>' + tabsHtml(A, 'path')
  root.querySelectorAll('.ga-node').forEach((b) => b.addEventListener('click', () => onNode(A, +b.getAttribute('data-i'))))
  root.querySelector('[data-ga="sound"]').addEventListener('click', () => { A.sound.toggle(); root.querySelector('[data-ga="sound"]').innerHTML = icon(A.sound.muted ? 'mute' : 'sound') })
  root.querySelector('[data-ga="settings"]').addEventListener('click', () => onSettings(A))
  wireTabs(A, root)
  if (!A.save.seen.path) A.commit(Object.assign({}, A.save, { seen: Object.assign({}, A.save.seen, { path: true }) }))
  const center = () => { try { scrollToNow(root) } catch (_) { /* fine without scrolling */ } }
  const trails = () => { try { drawTrails(root) } catch (e) { console.warn('genre-app: path trail not drawn', e) } }
  let lastW = 0
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver((list) => { const w = Math.round(list[0].contentRect.width); if (w !== lastW) { lastW = w; trails() } }) : null
  if (ro) ro.observe(root.querySelector('.ga-path-col'))
  return {
    el: root,
    destroy() { if (ro) ro.disconnect() },
    mounted() {
      requestAnimationFrame(() => { trails(); center() })
      // the banner height changes when the theme font arrives
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (root.isConnected) trails() })
    },
    relayout() { trails(); center() },
    next() {
      const fin = A.nodes.findIndex((n) => n.kind === 'final')
      return root.querySelector('[data-bot="node-now"]') || root.querySelector('.ga-node[data-i="' + fin + '"]')
    },
    key(e) { if (e.key === 'Enter') { const now = root.querySelector('[data-bot="node-now"]'); if (now) now.click() } },
  }
}
export { button }
