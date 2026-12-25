// Story screens of the game-like app engine (genre-app): the home screen in three variants (cover, ages,
// homes), the talk scene and the story choice. Each screen returns { el, next(skill), destroy(), key() }:
// next gives the element a person would press now (the bot and the frame scripts press it), or null.
import { el, button, bubble, typeText, toast } from './genre-app-ui.js'
import { esc, houseSvg, sceneSvg } from './genre-app-art-places.js'
import { picHtml, icon } from './genre-app-art-items.js'
import { chapterFill, shade } from './genre-app-look.js'
import { withTrait, withVars, heroAt } from './genre-app-run.js'
import { shuffled, mulberry } from './genre-app-steps.js'

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
/** Click an element the way a person does (scrolls it into view first). */
export function tapEl(node) {
  if (!node || node.disabled) return false
  try { node.scrollIntoView({ block: 'nearest' }) } catch (_) { /* old browsers: click anyway */ }
  node.click()
  return true
}
const q = (root, sel) => root.querySelector(sel)
/** Actor class: animals stand lower than people in the same scene. */
export const actorCls = (spec) => (spec && spec.kind !== 'person' ? ' is-animal' : '')

// ---------- home ----------

function goLabel(A) { return Object.keys(A.save.done).length ? A.t('continue') : A.t('start') }
function onGo(A) {
  A.sound.tap()
  if (!A.nodes.length) return toast(A.root, A.t('noLessons'))
  if (!Object.keys(A.save.done).length) return A.open(A.nodes[0])
  return A.go('path')
}
function homeText(A) {
  const th = A.theme
  const n = th.chapters.length
  const strip = th.chapters.map((c, i) => '<li style="--chip:' + chapterFill(c.color, th.look) + '"><span class="ga-chip-pic">' + picHtml(c.pic || c.reward.pic) + '</span><span>' + esc(c.title) + '</span></li>').join('')
  return '<div class="ga-home-text"><p class="ga-kicker">' + esc(A.t('chaptersOf', { n })) + '</p><h1 class="ga-title" data-ga="title">' + esc(th.title) + '</h1>' +
    (th.story.goal ? '<p class="ga-goal">' + esc(A.text(th.story.goal)) + '</p>' : '') +
    residents(A) + (n > 1 ? '<ol class="ga-chapters">' + strip + '</ol>' : '') + '</div>'
}
function residents(A) {
  const list = Object.values(A.theme.cast).filter((c) => c.letter || c.group)
  if (A.theme.home !== 'homes' || !list.length) return ''
  return '<ul class="ga-residents">' + list.map((c) => '<li><span class="ga-avatar">' + A.face(c, 'happy') + '</span><b>' + esc(A.text(c.name)) + ' <span class="ga-res-label">' + esc(c.label || c.letter.toUpperCase()) + '</span></b>' +
    (c.hi ? '<small>' + esc(A.text(c.hi)) + '</small>' : '') + '</li>').join('') + '</ul>'
}
function coverArt(A) {
  const th = A.theme
  const hero = A.hero(0)
  const guide = th.heroIsGuide ? '' : '<div class="ga-actor is-side' + actorCls(th.guide) + '">' + A.char(th.guide, 'idle') + '</div>'
  return '<div class="ga-home-art ga-cover">' + A.scene(0) + '<div class="ga-actors">' + '<div class="ga-actor' + actorCls(hero) + '">' + A.char(hero, 'happy') + '</div>' + guide + '</div></div>'
}
// Short caption under a figure: the age numbers of the chapter subtitle ("0-1 жас" -> "0-1"), else the title.
function ageLabel(c) {
  const m = /^\s*(\d+(?:\s*[-+]\s*\d*)?)/.exec(c.sub || '')
  return m ? m[1].replace(/\s+/g, '') : c.sub || c.title
}
function agesArt(A) {
  const th = A.theme
  const seen = new Set()
  const list = th.chapters.map((c, i) => ({ c, i, h: heroAt(th, i) })).filter((x) => { const k = x.h.age + ':' + x.h.role; if (seen.has(k)) return false; seen.add(k); return true }).slice(0, 7)
  const bands = th.chapters.map((c, i) => '<circle cx="200" cy="250" r="' + (230 - i * 22) + '" fill="' + chapterFill(c.color, th.look) + '"/>').join('')
  const people = list.map((x) => '<figure class="ga-age"><div class="ga-age-fig">' + A.char(x.h, 'idle', { cls: 'ga-still' }) + '</div><figcaption>' + esc(ageLabel(x.c)) + '</figcaption></figure>').join('')
  return '<div class="ga-home-art ga-ages"><svg class="ga-arc" viewBox="0 0 400 260" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><rect width="400" height="260" fill="var(--bg)"/>' + bands +
    '<circle cx="200" cy="250" r="' + Math.max(40, 230 - th.chapters.length * 22) + '" fill="var(--bg)"/></svg><div class="ga-age-row">' + people + '</div>' +
    (th.heroIsGuide ? '' : '<div class="ga-age-guide">' + A.char(th.guide, 'happy') + '</div>') + '</div>'
}
function homesArt(A) {
  const th = A.theme
  const res = Object.values(th.cast).filter((c) => c.letter || c.group).slice(0, 3)
  const houses = res.map((c, i) => '<div class="ga-home-house">' + houseSvg({ wall: chapterFill(th.chapters[i % th.chapters.length].color, th.look), who: A.char(c, 'happy'), label: c.label || c.letter.toUpperCase(), lit: i === 0 }) + '</div>').join('')
  return '<div class="ga-home-art ga-homes">' + sceneSvg('street', A.fill(0), th.look) + '<div class="ga-house-row">' + houses + '</div><div class="ga-actor is-front">' + A.char(th.guide, 'happy') + '</div></div>'
}

export function homeScreen(A) {
  const th = A.theme
  const art = th.home === 'ages' ? agesArt(A) : th.home === 'homes' ? homesArt(A) : coverArt(A)
  const root = el('div', 'ga-screen ga-home ga-home-' + th.home)
  root.innerHTML = art + '<div class="ga-home-side"><div class="ga-scroll">' + homeText(A) + '</div><div class="ga-foot">' + button(goLabel(A), { tone: 'main', bot: 'go' }) + '</div></div>'
  q(root, '[data-bot="go"]').addEventListener('click', () => onGo(A))
  return {
    el: root,
    next: () => q(root, '[data-bot="go"]'),
    key(e) { if (e.key === 'Enter') { e.preventDefault(); onGo(A) } },
  }
}

// ---------- scene with characters (talk and choice) ----------

function castOf(A, lines) {
  const keys = []
  const add = (k) => { const key = k === 'guide' && A.theme.heroIsGuide ? 'hero' : k; if (key && key !== 'you' && A.who(key) && !keys.includes(key)) keys.push(key) }
  lines.forEach((l) => add(l.who))
  if (!keys.length) add('guide')
  if (!keys.includes('hero') && keys.length < 3) keys.unshift('hero')
  return keys.slice(0, 3)
}
const SPOTS = { 1: [50], 2: [30, 70], 3: [20, 50, 80] }
function sceneHtml(A, ci, keys, art) {
  const xs = SPOTS[keys.length] || SPOTS[1]
  const actors = keys.map((k, i) => '<div class="ga-actor' + actorCls(A.who(k, ci)) + '" data-who="' + k + '" style="left:' + xs[i] + '%">' + A.char(A.who(k, ci), 'idle') + '</div>').join('')
  const photo = art ? '<img class="ga-scene ga-photo" src="' + esc(art) + '" alt="">' : ''
  return '<div class="ga-tscene" style="--fill:' + A.fill(ci) + '">' + A.scene(ci) + photo + '<div class="ga-actors">' + actors + '</div>' +
    '<button type="button" class="ga-iconbtn ga-close" data-bot="exit" aria-label="' + esc(A.t('exit')) + '">' + icon('close') + '</button></div>'
}
function setMood(A, root, ci, key, mood) {
  root.querySelectorAll('.ga-actor').forEach((a) => {
    const k = a.getAttribute('data-who')
    const m = k === key ? mood : 'idle'
    if (a.getAttribute('data-mood') === m) return
    a.setAttribute('data-mood', m)
    a.innerHTML = A.char(A.who(k, ci), m)
    a.classList.toggle('is-speaking', k === key)
  })
}
function speakerKey(A, who) { return who === 'guide' && A.theme.heroIsGuide ? 'hero' : who }
function spotOf(keys, key) { const xs = SPOTS[keys.length] || SPOTS[1]; const i = keys.indexOf(key); return (i < 0 ? 50 : xs[i]) + '%' }
function tailX(root, key) {
  const a = key && root.querySelector('.ga-actor[data-who="' + key + '"]')
  return a ? a.style.left : ''
}

// ---------- talk ----------

function lineHtml(A, ci, l, root) {
  const key = speakerKey(A, l.who)
  if (l.who === 'you') return '<div class="ga-replies">' + l.replies.map((r, i) => '<button type="button" class="ga-reply" data-bot="reply" data-i="' + i + '">' + esc(A.text(r)) + '</button>').join('') + '</div>'
  const who = key ? A.who(key, ci) : null
  const x = tailX(root, key)
  const b = bubble({ name: who ? A.text(who.name) : '', face: who ? A.face(who, 'idle') : '', text: '', tail: x ? 'up' : '', style: x ? '--tx:calc(' + x + ' - 24px)' : '', cls: key ? '' : 'is-narrator' })
  if (!l.ask) return b
  const opts = shuffled(mulberry(l.ask.length + ci), [l.a].concat(l.wrong))
  return b + '<div class="ga-cards ga-ask">' + opts.map((o, i) => '<button type="button" class="ga-card" data-bot="ask" data-ok="' + (o === l.a ? 1 : 0) + '">' + (o.pic ? '<span class="ga-card-pic">' + picHtml(o.pic) + '</span>' : '') + '<span>' + esc(A.text(o.text)) + '</span><span class="ga-mark"></span></button>').join('') + '</div>'
}

export function talkScreen(A, args) {
  const ci = args.ci || 0
  const lines = args.lines || []
  const root = el('div', 'ga-screen ga-talk')
  const art = A.theme.art && A.theme.art.chapters[ci]
  root.innerHTML = sceneHtml(A, ci, castOf(A, lines), art) + '<div class="ga-tside"><div class="ga-scroll ga-tbody" data-ga="body"></div><div class="ga-foot ga-tfoot"><div class="ga-dots">' +
    lines.map(() => '<i></i>').join('') + '</div>' + button(A.t('next'), { tone: 'main', bot: 'next' }) + '</div></div>'
  const body = q(root, '[data-ga="body"]'), next = q(root, '[data-bot="next"]')
  const S = { i: -1, typing: null, open: false, closed: false }
  const finish = () => { if (S.closed) return; S.closed = true; A.sound.tap(); (args.then || (() => A.go('path')))() }
  const show = (i) => showLine(A, ci, lines, i, S, root, body, next)
  next.addEventListener('click', () => {
    if (S.typing && !S.typing.finished) return S.typing.skip()
    if (S.open) { A.sound.deny(); return null }
    A.sound.tap()
    return S.i + 1 < lines.length ? show(S.i + 1) : finish()
  })
  body.addEventListener('click', (e) => { if (S.typing && !S.typing.finished && !e.target.closest('button')) S.typing.skip() })
  q(root, '[data-bot="exit"]').addEventListener('click', () => { S.closed = true; A.go('path') })
  if (!lines.length) setTimeout(finish, 0)
  else show(0)
  return {
    el: root,
    destroy() { S.closed = true; if (S.typing) S.typing.skip() },
    next: () => nextTalk(root, S, next),
    key(e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); next.click() } else if (e.key === 'Escape') A.go('path') },
  }
}
function showLine(A, ci, lines, i, S, root, body, next) {
  const l = lines[i]
  S.i = i
  S.open = !!(l.replies || l.ask)
  root.querySelectorAll('.ga-dots i').forEach((d, k) => { d.className = k < i ? 'is-done' : k === i ? 'is-now' : '' })
  const key = speakerKey(A, l.who)
  setMood(A, root, ci, l.who === 'you' ? 'hero' : key, l.mood === 'talk' || !l.mood ? 'talk' : l.mood)
  body.innerHTML = lineHtml(A, ci, l, root)
  body.scrollTop = 0
  next.disabled = S.open
  const say = body.querySelector('.ga-say')
  if (say) {
    S.typing = typeText(say, A.text(l.text || l.ask), A.fast ? 0 : 28, () => A.sound.type())
    S.typing.done.then(() => { if (S.i === i && !l.ask) setMood(A, root, ci, key, l.mood === 'talk' ? 'idle' : l.mood || 'idle') })
  } else S.typing = null
  if (l.replies) wireReplies(A, body, S, next)
  if (l.ask) wireAsk(A, ci, l, body, S, next)
}
function wireReplies(A, body, S, next) {
  body.querySelectorAll('[data-bot="reply"]').forEach((b) => b.addEventListener('click', () => {
    if (!S.open) return
    S.open = false
    A.sound.pop()
    body.querySelectorAll('[data-bot="reply"]').forEach((x) => { x.disabled = true; x.classList.toggle('is-picked', x === b) })
    next.disabled = false
  }))
}
function wireAsk(A, ci, l, body, S, next) {
  body.querySelectorAll('[data-bot="ask"]').forEach((b) => b.addEventListener('click', () => {
    if (!S.open) return
    if (S.typing) S.typing.skip()
    S.open = false
    const ok = b.getAttribute('data-ok') === '1'
    body.querySelectorAll('[data-bot="ask"]').forEach((x) => { x.disabled = true; if (x.getAttribute('data-ok') === '1') x.classList.add('is-ok'); else if (x === b) x.classList.add('is-bad') })
    if (ok) A.sound.ok(1); else A.sound.bad()
    if (l.why) body.insertAdjacentHTML('beforeend', '<p class="ga-why">' + esc(A.text(l.why)) + '</p>')
    next.disabled = false
  }))
}
function nextTalk(root, S, next) {
  if (S.closed) return null
  if (S.open && !(S.typing && !S.typing.finished)) return root.querySelector('[data-bot="reply"]:not(:disabled)') || root.querySelector('[data-bot="ask"][data-ok="1"]:not(:disabled)')
  return next
}

// ---------- story choice ----------

export function choiceScreen(A, args) {
  const ci = args.ci || 0
  const ch = A.theme.chapters[ci]
  const c = ch.choice
  const root = el('div', 'ga-screen ga-talk ga-choice')
  const keys = castOf(A, [{ who: 'hero' }, { who: 'guide' }])
  const cards = c.options.map((o, i) => '<button type="button" class="ga-card" data-bot="option" data-i="' + i + '">' + (o.pic ? '<span class="ga-card-pic">' + picHtml(o.pic) + '</span>' : '') + '<span>' + esc(A.text(o.text)) + '</span><span class="ga-mark"></span><kbd class="ga-key">' + (i + 1) + '</kbd></button>').join('')
  const gk = speakerKey(A, 'guide')
  root.innerHTML = sceneHtml(A, ci, keys, A.theme.art && A.theme.art.chapters[ci]) + '<div class="ga-tside"><div class="ga-scroll ga-tbody"><p class="ga-kicker">' + esc(A.t('choice')) + '</p>' +
    bubble({ name: A.nameOf(gk, ci), face: A.face(A.who(gk, ci), 'think'), text: A.text(c.say || A.t('who')), tail: 'up', style: '--tx:calc(' + spotOf(keys, gk) + ' - 24px)', cls: 'ga-ask-q' }) +
    '<div class="ga-cards" data-ga="opts">' + cards + '</div><div data-ga="reply"></div></div><div class="ga-foot">' + button(A.t('next'), { tone: 'main', bot: 'next', off: true }) + '</div></div>'
  const S = { picked: -1, closed: false }
  const next = q(root, '[data-bot="next"]')
  root.querySelectorAll('[data-bot="option"]').forEach((b) => b.addEventListener('click', () => pickOption(A, ci, c, +b.getAttribute('data-i'), root, S, gk)))
  next.addEventListener('click', () => { if (S.picked < 0 || S.closed) { A.sound.deny(); return } S.closed = true; A.sound.tap(); A.done(args.node) })
  q(root, '[data-bot="exit"]').addEventListener('click', () => A.go('path'))
  setTimeout(() => setMood(A, root, ci, gk, 'think'), 0)
  return {
    el: root,
    next() {
      if (S.closed) return null
      if (S.picked >= 0) return next
      const i = c.options.findIndex((o, k) => o.ok && !root.querySelector('[data-bot="option"][data-i="' + k + '"]').disabled)
      return root.querySelector('[data-bot="option"][data-i="' + Math.max(0, i) + '"]')
    },
    key(e) {
      const n = parseInt(e.key, 10)
      if (n >= 1 && n <= c.options.length) { const b = root.querySelector('[data-bot="option"][data-i="' + (n - 1) + '"]'); if (b) b.click() } else if (e.key === 'Enter') next.click()
      else if (e.key === 'Escape') A.go('path')
    },
  }
}
function pickOption(A, ci, c, i, root, S, gk) {
  if (S.picked >= 0) return
  const o = c.options[i]
  const card = root.querySelector('[data-bot="option"][data-i="' + i + '"]')
  const box = root.querySelector('[data-ga="reply"]')
  const say = (text, mood) => { box.innerHTML = bubble({ name: A.nameOf(gk, ci), face: A.face(A.who(gk, ci), mood), text, cls: 'ga-reply-b' }); setMood(A, root, ci, gk, mood) }
  if (!o.ok) {
    A.sound.bad()
    card.classList.add('is-bad'); card.disabled = true
    say(A.text(o.reply || A.t('tryAgain')), 'think')
    return
  }
  S.picked = i
  A.sound.ok(1)
  root.querySelectorAll('[data-bot="option"]').forEach((b) => { b.disabled = true; if (b === card) b.classList.add('is-ok'); else b.classList.add('is-gone') })
  say(A.text(o.reply || A.t('interesting')), 'happy')
  A.commit(withTrait(withVars(A.save, o.set), o.trait))
  if (o.trait) toast(A.root, '+ ' + o.trait)
  A.emit('choice', { ci, option: i, trait: o.trait, set: o.set })
  root.querySelector('[data-bot="next"]').disabled = false
  setTimeout(() => { try { box.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) } catch (_) { /* no smooth scroll: fine */ } }, 50)
}
export { wait, shade }
