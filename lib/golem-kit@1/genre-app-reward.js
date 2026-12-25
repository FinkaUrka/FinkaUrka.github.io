// Reward screens of the game-like app engine (genre-app): lesson result, chest (the big button opens it),
// atlas page, "grew up", album and the finale (sections 7.7-7.11). No hearts, no gems, no result tiles.
import { el, button, bubble, confetti } from './genre-app-ui.js'
import { esc, chestSvg } from './genre-app-art-places.js'
import { picHtml, icon, streakIcon } from './genre-app-art-items.js'
import { withAlbum, withDone, streakOf, dayOf, heroAt } from './genre-app-run.js'
import { chapterFill } from './genre-app-look.js'
import { geo } from './genre-app-art-people.js'
import { weekHtml, tabsHtml, wireTabs } from './genre-app-path.js'
import { barsHtml, lifeBars } from './genre-app-screens2.js'

const COLORS = ['#ffd166', '#f29bb5', '#86bdea', '#7fd0ad', '#a998e4', '#f5a877']
// confetti falls inside the screen, behind its cards and buttons (final check 11.12.2026: it covered the text)
const party = (A, n, host) => { if (!A.calm && !A.fast) confetti(host || A.root, COLORS, n) }
function frame(cls, body, foot) {
  const root = el('div', 'ga-screen ga-reward ' + cls)
  root.innerHTML = '<div class="ga-scroll"><div class="ga-reward-in">' + body + '</div></div><div class="ga-foot">' + foot + '</div>'
  return root
}
const mmss = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')

// ---------- lesson result ----------

export function resultScreen(A, args) {
  const ch = A.theme.chapters[args.ci] || A.theme.chapters[0]
  const lesson = ch.lessons[args.li] || {}
  const r = args.res || { stars: 1, accuracy: 0, xp: 0, seconds: 0 }
  const stars = [0, 1, 2].map((i) => '<span class="ga-bigstar' + (i < r.stars ? ' is-on' : '') + '" style="animation-delay:' + (0.25 + i * 0.18) + 's">' + icon(i < r.stars ? 'star' : 'starOff') + '</span>').join('')
  const streak = streakOf(A.save.days, dayOf())
  const body = '<div class="ga-party">' + A.char(A.theme.guide, A.adults ? 'happy' : 'party') + '</div><h1 class="ga-title">' + esc(A.t('lessonDone')) + '</h1>' +
    '<p class="ga-storyline">' + esc(A.text(lesson.title || ch.title)) + '</p><div class="ga-stars">' + stars + '</div>' +
    '<p class="ga-statline">' + esc(A.t('accuracy')) + ' ' + r.accuracy + '% · ' + mmss(r.seconds) + '</p>' +
    '<p class="ga-xp">+<b data-ga="xp">0</b> ' + esc(A.t('xp')) + '</p>' +
    // a class plays together on one screen: its own days in a row mean nothing there
    (A.klass ? '' : '<p class="ga-streakline">' + streakIcon(A.theme.look) + esc(A.t('streakDays', { n: streak })) + '</p>')
  const root = frame('ga-result', body + (A.klass ? A.klass.resultHtml(false) : ''), button(A.t('next'), { tone: 'main', bot: 'next' }))
  const xp = root.querySelector('[data-ga="xp"]')
  const t0 = performance.now()
  const tick = () => { const k = Math.min(1, (performance.now() - t0) / 700); xp.textContent = String(Math.round(r.xp * k)); if (k < 1 && root.isConnected) requestAnimationFrame(tick) }
  requestAnimationFrame(tick)
  A.sound.levelup()
  party(A, 70, root)
  let gone = false
  const next = () => { if (gone) return; gone = true; A.sound.tap(); A.go('path') }
  root.querySelector('[data-bot="next"]').addEventListener('click', next)
  return { el: root, next: () => root.querySelector('[data-bot="next"]'), key: (e) => { if (e.key === 'Enter') next() } }
}

// ---------- chest ----------

export function chestScreen(A, args) {
  const ci = args.ci || 0
  const rw = A.theme.chapters[ci].reward
  const body = '<button type="button" class="ga-iconbtn ga-close" data-ga="close" aria-label="' + esc(A.t('exit')) + '">' + icon('close') + '</button>' +
    '<p class="ga-kicker">' + esc(A.t('reward')) + '</p><div class="ga-chest-stage" data-ga="stage" style="--fill:' + A.fill(ci) + '"><span class="ga-glow-ring"></span>' + chestSvg() + '<span class="ga-prize">' + picHtml(rw.pic) + '</span></div>' +
    '<h1 class="ga-title" data-ga="title">' + esc(A.t('tapToOpen')) + '</h1><p class="ga-goal" data-ga="line"></p>'
  const root = frame('ga-chest-s', body, button(A.t('open'), { tone: 'main', bot: 'open' }))
  const S = { open: false, gone: false }
  const main = root.querySelector('.ga-foot .ga-btn')
  const leave = () => { if (S.gone) return; S.gone = true; A.sound.tap(); A.done(args.node) }
  const open = () => {
    if (S.open) return false
    S.open = true
    root.classList.add('is-open')
    A.sound.win(); party(A, 90, root)
    root.querySelector('[data-ga="title"]').textContent = rw.name
    root.querySelector('[data-ga="line"]').textContent = A.text(rw.line)
    A.commit(withAlbum(A.save, 'c' + ci))
    main.querySelector('span').textContent = A.t('next')
    main.setAttribute('data-bot', 'next')
    return true
  }
  main.addEventListener('click', () => { if (!open()) leave() })
  root.querySelector('[data-ga="stage"]').addEventListener('click', open)
  root.querySelector('[data-ga="close"]').addEventListener('click', () => { if (open()) setTimeout(leave, A.fast ? 0 : 1300); else leave() })
  return { el: root, next: () => (S.gone ? null : main), key: (e) => { if (e.key === 'Enter') main.click() } }
}

// ---------- atlas page ----------

function atlasHtml(A, ci) {
  const ch = A.theme.chapters[ci]
  const words = ch.words.slice(0, 6)
  const n = Math.max(1, words.length)
  let lines = '', labels = ''
  words.forEach((w, k) => {
    const a = (-90 + (360 * k) / n) * (Math.PI / 180)
    const x = 50 + 36 * Math.cos(a), y = 50 + 38 * Math.sin(a)
    const c = Math.cos(a), s = Math.sin(a)
    lines += '<line x1="' + (50 + 19 * c).toFixed(1) + '" y1="' + (50 + 19 * s).toFixed(1) + '" x2="' + (50 + 29 * c).toFixed(1) + '" y2="' + (50 + 30 * s).toFixed(1) + '"/><circle cx="' + (50 + 19 * c).toFixed(1) + '" cy="' + (50 + 19 * s).toFixed(1) + '" r="1.2"/>'
    // side labels hold to the page edge so a long word never leaves the page
    const pos = c > 0.3 ? 'right:3%;top:' + y.toFixed(1) + '%;--tx:0' : c < -0.3 ? 'left:3%;top:' + y.toFixed(1) + '%;--tx:0' : 'left:' + x.toFixed(1) + '%;top:' + y.toFixed(1) + '%'
    labels += '<span class="ga-callout" style="' + pos + ';animation-delay:' + (0.2 + k * 0.12).toFixed(2) + 's">' + esc(w.text) + '</span>'
  })
  return '<div class="ga-atlas" style="--fill:' + A.fill(ci) + '"><svg class="ga-atlas-lines" viewBox="0 0 100 100" aria-hidden="true">' + lines + '</svg><div class="ga-atlas-pic">' + picHtml(ch.reward.pic || ch.pic) + '</div>' + labels + '</div>'
}
export function pageScreen(A, args) {
  const ci = args.ci || 0
  const rw = A.theme.chapters[ci].reward
  const body = '<p class="ga-kicker">' + esc(A.t('newPage')) + ' · ' + esc(A.t('pageOf', { n: ci + 1 })) + '</p>' + atlasHtml(A, ci) + '<h1 class="ga-title">' + esc(rw.name) + '</h1>' + (rw.line ? '<p class="ga-goal">' + esc(A.text(rw.line)) + '</p>' : '')
  const root = frame('ga-page-s', body, button(A.t('next'), { tone: 'main', bot: 'next' }))
  A.commit(withAlbum(A.save, 'c' + ci))
  A.sound.win()
  let gone = false
  const next = () => { if (gone) return; gone = true; A.sound.tap(); A.done(args.node) }
  root.querySelector('[data-bot="next"]').addEventListener('click', next)
  return { el: root, next: () => root.querySelector('[data-bot="next"]'), key: (e) => { if (e.key === 'Enter') next() } }
}

// ---------- grew up ----------

export function grownScreen(A, args) {
  const ci = args.ci || 0
  const th = A.theme
  const a = heroAt(th, ci), b = heroAt(th, ci + 1)
  const ca = th.chapters[ci], cb = th.chapters[ci + 1]
  // adults do not "grow up": years go by
  const word = a.age >= 20 && b.age >= 20 ? 'yearsGone' : th.hero.gender === 'f' ? 'grewF' : th.hero.gender === 'm' ? 'grewM' : 'grewN'
  // both figures in one scale on one floor; a dashed line marks the old height, so the step is seen at a glance
  const top = Math.max(0.02, (194 - geo(a.age).H - 6) / 200).toFixed(3)
  const cap = (k, c) => '<figcaption><small>' + esc(A.t(k)) + '</small>' + esc(c.sub || c.title) + '</figcaption>'
  const body = '<h1 class="ga-title">' + esc(A.t(word, { name: A.text(th.hero.name) })) + '</h1><div class="ga-grow-row" style="--t:' + top + '"><span class="ga-grow-line" aria-hidden="true"></span>' +
    '<figure class="is-old"><div class="ga-grow-fig">' + A.char(a, 'idle', { cls: 'ga-still' }) + '</div>' + cap('wasNow', ca) + '</figure><span class="ga-grow-arrow">' + icon('arrow') + '</span>' +
    '<figure class="is-new"><div class="ga-grow-fig">' + A.char(b, 'happy') + '</div>' + cap('nowIs', cb) + '</figure></div>' +
    '<div class="ga-postcard" style="--fill:' + A.fill(ci + 1) + '">' + A.scene(ci + 1) + '<p><small>' + esc(A.t('chapter', { n: ci + 2 })) + '</small>' + esc(cb.title) + '</p></div>'
  const root = frame('ga-grown', body, button(A.t('next'), { tone: 'main', bot: 'next' }))
  A.sound.levelup()
  let gone = false
  const next = () => { if (gone) return; gone = true; A.sound.tap(); A.go('path') }
  root.querySelector('[data-bot="next"]').addEventListener('click', next)
  return { el: root, next: () => root.querySelector('[data-bot="next"]'), key: (e) => { if (e.key === 'Enter') next() } }
}

// ---------- album ----------

function chipList(list) { return list.length ? '<ul class="ga-chips">' + list.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '' }
export function albumScreen(A) {
  const th = A.theme
  const items = th.chapters.map((c, i) => {
    const got = A.save.album.includes('c' + i)
    return '<li class="ga-album-item' + (got ? ' is-got' : '') + '" style="--fill:' + chapterFill(c.color, th.look) + '"><span class="ga-album-pic">' + picHtml(c.reward.pic) + '</span><b>' + esc(got ? c.reward.name : c.title) + '</b>' +
      (got && c.reward.line ? '<small>' + esc(A.text(c.reward.line)) + '</small>' : '') + '</li>'
  }).join('')
  const root = el('div', 'ga-screen ga-album')
  root.innerHTML = '<div class="ga-top"><h1 class="ga-top-title">' + esc(th.album.name) + '</h1></div><div class="ga-scroll"><div class="ga-album-in">' +
    '<section><p class="ga-kicker">' + esc(A.t('week')) + '</p>' + weekHtml(A) + '</section><section><p class="ga-kicker">' + esc(A.t('rewards')) + '</p><ul class="ga-album-grid">' + items + '</ul></section>' +
    (A.save.traits.length ? '<section><p class="ga-kicker">' + esc(A.t('traits')) + '</p>' + chipList(A.save.traits) + '</section>' : '') +
    (A.save.words.length ? '<section><p class="ga-kicker">' + esc(A.t('words')) + '</p>' + chipList(A.save.words.slice(-40)) + '</section>' : '') +
    '</div></div><div class="ga-foot ga-album-foot">' + button(A.t('toPath'), { tone: 'main', bot: 'toPath' }) + '</div>' + tabsHtml(A, 'album')
  root.querySelector('[data-bot="toPath"]').addEventListener('click', () => { A.sound.tap(); A.go('path') })
  wireTabs(A, root)
  return { el: root, next: () => root.querySelector('[data-bot="toPath"]'), key: (e) => { if (e.key === 'Enter' || e.key === 'Escape') A.go('path') } }
}

// ---------- finale ----------

function finaleCast(A) {
  const th = A.theme
  const seen = new Set()
  const ages = th.chapters.map((c, i) => heroAt(th, i)).filter((h) => { const k = h.age + ':' + h.role; if (seen.has(k)) return false; seen.add(k); return true })
  const list = ages.length >= 3 ? ages.slice(-5) : [heroAt(th, th.chapters.length - 1)].concat(th.heroIsGuide ? [] : [th.guide], Object.values(th.cast)).slice(0, 4)
  return list.map((c, i) => '<div class="ga-final-fig">' + A.char(c, i === list.length - 1 || ages.length < 3 ? 'party' : 'happy', { cls: A.adults ? 'ga-still' : '' }) + '</div>').join('')
}
export function finalScreen(A, args) {
  const th = A.theme
  const ci = th.chapters.length - 1
  const lines = th.story.finale.filter((l) => l.text).map((l) => { const c = A.who(l.who === 'guide' && th.heroIsGuide ? 'hero' : l.who, ci); return bubble({ name: c ? A.text(c.name) : '', face: c ? A.face(c, 'happy') : '', text: A.text(l.text), cls: 'ga-final-b' }) }).join('')
  const thread = th.story.thread && th.story.thread.pic ? '<div class="ga-thread-back">' + picHtml(th.story.thread.pic) + (th.story.thread.name ? '<small>' + esc(th.story.thread.name) + '</small>' : '') + '</div>' : ''
  const body = '<div class="ga-final-stage" style="--fill:' + A.fill(ci) + '">' + A.scene(ci) + '<div class="ga-final-row">' + finaleCast(A) + '</div></div>' + thread +
    '<h1 class="ga-title">' + esc(th.title) + '</h1>' + (A.klass ? A.klass.resultHtml(true) : '') + lines + (A.save.traits.length ? '<p class="ga-kicker">' + esc(A.t('traits')) + '</p>' + chipList(A.save.traits) : '')
  const root = frame('ga-final', body + (A.theme.life ? barsHtml(A, lifeBars(A), true) : ''), '<div class="ga-two">' + button(A.t('album'), { tone: 'ghost', bot: 'album' }) + button(A.t('toPath'), { tone: 'main', bot: 'toPath' }) + '</div>')
  if (args.node && !A.save.done[args.node.id]) A.commit(withDone(A.save, args.node.id, 3, A.nodes))
  A.finalShown = true
  A.sound.win(); party(A, 110, root)
  A.emit('final', { xp: A.save.xp, traits: A.save.traits.slice() })
  root.querySelector('[data-bot="album"]').addEventListener('click', () => { A.sound.tap(); A.go('album') })
  root.querySelector('[data-bot="toPath"]').addEventListener('click', () => { A.sound.tap(); A.go('path') })
  return { el: root, next: () => null, key: (e) => { if (e.key === 'Enter') A.go('path') } }
}
