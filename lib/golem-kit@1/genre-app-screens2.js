// Newer screens of the game-like app engine (genre-app): the exam scene (rules, then a lesson of mixed questions
// without repeats), the exam result (passed with a medal or "almost" with a retry) and the life screen (age in
// the header, 2-4 bars, events whose choices move the bars). Each screen returns { el, next(), key() }.
import { el, button, bubble, toast, confetti } from './genre-app-ui.js'
import { esc } from './genre-app-art-places.js'
import { picHtml, icon } from './genre-app-art-items.js'
import { withDone, withDay, withXp, withBars, withTrait, withVars, dayOf } from './genre-app-run.js'
import { applyChange, canPick, startBars } from './genre-app-theme2.js'
import { ageText } from './genre-app-i18n2.js'
import { actorCls } from './genre-app-screens.js'

const COLORS = ['#ffd166', '#f29bb5', '#86bdea', '#7fd0ad', '#a998e4', '#f5a877']
const examOfNode = (A, node) => (node.course ? A.theme.exam : A.theme.chapters[node.ci].exam)

function stageHtml(A, ci, place, keys, mood) {
  const scene = place ? A.sceneAt(place, ci) : A.scene(ci)
  const xs = keys.length === 1 ? [50] : [32, 68]
  const actors = keys.map((k, i) => '<div class="ga-actor' + actorCls(A.who(k, ci)) + '" style="left:' + xs[i] + '%">' + A.char(A.who(k, ci), k === 'guide' ? mood : 'idle') + '</div>').join('')
  return '<div class="ga-tscene" style="--fill:' + A.fill(ci) + '">' + scene + '<div class="ga-actors">' + actors + '</div>' +
    '<button type="button" class="ga-iconbtn ga-close" data-bot="exit" aria-label="' + esc(A.t('exit')) + '">' + icon('close') + '</button></div>'
}

// ---------- exam scene ----------

export function examScreen(A, args) {
  const node = args.node
  const ex = examOfNode(A, node)
  const ci = node.ci
  const keys = A.theme.heroIsGuide ? ['hero'] : ['hero', 'guide']
  const gk = A.theme.heroIsGuide ? 'hero' : 'guide'
  const line = ex.intro.find((l) => l.text)
  const say = line ? A.text(line.text) : A.t('examLead', { n: ex.steps.length, k: ex.need })
  const kicker = ex.course ? A.t('courseExam') : A.t('exam') + ' · ' + A.t('chapter', { n: ci + 1 })
  const root = el('div', 'ga-screen ga-talk ga-examscreen')
  root.innerHTML = stageHtml(A, ci, ex.place, keys, 'think') + '<div class="ga-tside"><div class="ga-scroll ga-tbody"><p class="ga-kicker">' + esc(kicker) + '</p>' +
    '<h1 class="ga-title ga-exam-title"><span class="ga-exam-medal">' + picHtml(ex.course ? 'diploma' : 'medal') + '</span>' + esc(ex.title) + '</h1>' +
    bubble({ name: A.nameOf(gk, ci), face: A.face(A.who(gk, ci), 'think'), text: say, tail: '' }) +
    (line ? '<p class="ga-cap ga-exam-rule">' + esc(A.t('examLead', { n: ex.steps.length, k: ex.need })) + '</p>' : '') +
    '</div><div class="ga-foot">' + button(A.t('examGo'), { tone: 'main', bot: 'go' }) + '</div></div>'
  let gone = false
  const go = () => { if (gone) return; gone = true; A.sound.tap(); A.go('lesson', { ci, li: 0, node, exam: ex }) }
  root.querySelector('[data-bot="go"]').addEventListener('click', go)
  root.querySelector('[data-bot="exit"]').addEventListener('click', () => { gone = true; A.go('path') })
  return { el: root, next: () => (gone ? null : root.querySelector('[data-bot="go"]')), key: (e) => { if (e.key === 'Enter') go(); else if (e.key === 'Escape') A.go('path') } }
}

/** Called by the lesson screen when an exam lesson ends: passed marks the node done. */
export function examDone(A, args, res, L) {
  const node = args.node
  const ex = examOfNode(A, node)
  const right = L.right
  const passed = right >= ex.need
  if (passed) A.commit(withXp(withDay(withDone(A.save, node.id, res.stars, A.nodes), dayOf()), res.xp + 20))
  A.emit('exam', { id: node.id, passed, right, need: ex.need })
  return A.go('examres', { node, res, right, passed })
}

export function examResultScreen(A, args) {
  const ex = examOfNode(A, args.node)
  const ok = args.passed
  const total = ex.steps.length
  const body = '<div class="ga-exam-badge' + (ok ? ' is-ok' : '') + '">' + picHtml(ex.course ? 'diploma' : 'medal') + '</div>' +
    '<div class="ga-party">' + A.char(A.theme.guide, ok ? (A.adults ? 'happy' : 'party') : 'think') + '</div>' +
    '<h1 class="ga-title">' + esc(A.t(ok ? 'examPassed' : 'examFailed')) + '</h1><p class="ga-storyline">' + esc(ex.title) + '</p>' +
    '<p class="ga-statline ga-exam-score"><b>' + esc(A.t('examScore', { n: args.right, m: total })) + '</b></p>' +
    (ok ? '' : '<p class="ga-goal">' + esc(A.t('examNeed', { n: ex.need - args.right })) + '</p>')
  const foot = ok ? button(A.t('next'), { tone: 'main', bot: 'next' })
    : '<div class="ga-two">' + button(A.t('toPath'), { tone: 'ghost', bot: 'toPath' }) + button(A.t('examAgain'), { tone: 'main', bot: 'again' }) + '</div>'
  const root = el('div', 'ga-screen ga-reward ga-examres')
  root.innerHTML = '<div class="ga-scroll"><div class="ga-reward-in">' + body + '</div></div><div class="ga-foot">' + foot + '</div>'
  if (ok) { A.sound.win(); if (!A.calm && !A.fast) confetti(root, COLORS, 90) } else A.sound.bad()
  let gone = false
  const leave = (fn) => () => { if (gone) return; gone = true; A.sound.tap(); fn() }
  const main = root.querySelector(ok ? '[data-bot="next"]' : '[data-bot="again"]')
  main.addEventListener('click', leave(() => (ok ? A.go('path') : A.open(args.node))))
  if (!ok) root.querySelector('[data-bot="toPath"]').addEventListener('click', leave(() => A.go('path')))
  return { el: root, next: () => (gone ? null : main), key: (e) => { if (e.key === 'Enter') main.click() } }
}

// ---------- life ----------

/** Bars as rows (life screen, PC path card) or as small chips (path top on a phone, finale). */
export function barsHtml(A, bars, small) {
  const life = A.theme.life
  if (!life) return ''
  const v = (k) => (bars[k] == null ? 50 : bars[k])
  if (small) return '<ul class="ga-barchips">' + life.bars.map((b) => '<li style="--bar:' + b.color + '" title="' + esc(b.name) + '">' + icon('bar-' + b.icon) + '<b>' + v(b.key) + '</b></li>').join('') + '</ul>'
  return '<ul class="ga-bars" data-ga="bars">' + life.bars.map((b) => '<li style="--bar:' + b.color + '" data-bar="' + b.key + '"><span class="ga-bar-ico">' + icon('bar-' + b.icon) + '</span><span class="ga-bar-name">' + esc(b.name) + '</span>' +
    '<span class="ga-bar-track"><i style="width:' + v(b.key) + '%"></i></span><b class="ga-bar-val">' + v(b.key) + '</b><span class="ga-bar-delta"></span></li>').join('') + '</ul>'
}
export function lifeBars(A) {
  return Object.assign(startBars(A.theme.life), A.save.bars)
}
function lifeHead(A, ci) {
  const h = A.hero(ci), ch = A.theme.chapters[ci]
  const age = h.kind === 'person' && h.age != null ? ageText(h.age, A.lang, A.t) : ''
  return '<div class="ga-lifehead"><button type="button" class="ga-iconbtn is-flat" data-bot="exit" aria-label="' + esc(A.t('exit')) + '">' + icon('close') + '</button>' +
    '<div class="ga-lifehead-t"><p class="ga-kicker">' + esc(A.t('life') + ' · ' + (age ? ch.title : ch.sub || A.t('chapter', { n: ci + 1 }))) + '</p>' + (age ? '<h1 class="ga-age-big">' + esc(age) + '</h1>' : '<h1 class="ga-age-big">' + esc(ch.title) + '</h1>') + '</div></div>'
}
function optionHtml(A, o, i, bars) {
  const ok = canPick(bars, o.need)
  const lack = Object.keys(o.need).find((k) => (bars[k] == null ? 50 : bars[k]) < o.need[k])
  const bar = lack && A.theme.life.bars.find((b) => b.key === lack)
  return '<button type="button" class="ga-card ga-lifeopt' + (ok ? '' : ' is-locked') + '" data-bot="opt" data-key data-i="' + i + '"' + (ok ? '' : ' disabled') + '>' +
    (o.pic ? '<span class="ga-card-pic">' + picHtml(o.pic) + '</span>' : '') + '<span class="ga-card-t">' + esc(A.text(o.text)) +
    (bar ? '<small>' + icon('lock') + esc(A.t('needBar', { bar: bar.name, n: o.need[lack] })) + '</small>' : '') + '</span><span class="ga-mark"></span></button>'
}
function eventHtml(A, ci, e, bars) {
  const c = A.who(e.who === 'guide' && A.theme.heroIsGuide ? 'hero' : e.who, ci)
  return '<p class="ga-kicker">' + esc(A.t('event')) + '</p>' + (e.pic ? '<div class="ga-qpic ga-event-pic">' + picHtml(e.pic) + '</div>' : '') +
    bubble({ name: c ? A.text(c.name) : '', face: c ? A.face(c, 'think') : '', text: A.text(e.say) }) +
    '<div class="ga-cards" data-ga="opts">' + e.options.map((o, i) => optionHtml(A, o, i, bars)).join('') + '</div><div data-ga="reply"></div>'
}

function lifeFrame(A, ci) {
  return lifeHead(A, ci) + '<div class="ga-life-main"><div class="ga-life-left"><div class="ga-life-stage" style="--fill:' + A.fill(ci) + '">' + A.scene(ci) +
    '<div class="ga-actor' + actorCls(A.hero(ci)) + '" data-ga="hero">' + A.char(A.hero(ci), 'idle') + '</div></div>' + barsHtml(A, lifeBars(A)) + '</div>' +
    '<div class="ga-life-right"><div class="ga-scroll ga-life-scroll"><div class="ga-life-event" data-ga="event"></div></div><div class="ga-foot">' + button(A.t('next'), { tone: 'main', bot: 'next', off: true }) + '</div></div></div>'
}
/** The person picks option i of the current life event: bars move, the hero reacts, the reply shows. */
function lifePick(A, L, i) {
  const { root, S, events, ci } = L
  const o = events[S.i].options[i]
  if (S.picked || !canPick(lifeBars(A), o.need)) { A.sound.deny(); return }
  S.picked = true
  const before = lifeBars(A), after = applyChange(before, o.change)
  A.commit(withBars(withTrait(withVars(A.save, o.set), o.trait), after))
  root.querySelectorAll('[data-bot="opt"]').forEach((b, k) => { b.disabled = true; b.classList.add(k === i ? 'is-sel' : 'is-gone') })
  moveBars(A, root, before, after)
  const good = Object.values(o.change).reduce((a, b) => a + b, 0) >= 0
  A.sound[good ? 'ok' : 'bad'](1)
  root.querySelector('[data-ga="hero"]').innerHTML = A.char(A.hero(ci), good ? 'happy' : 'sad')
  const rep = root.querySelector('[data-ga="reply"]')
  if (o.reply) { rep.innerHTML = bubble({ text: A.text(o.reply), cls: 'ga-reply-b' }); try { rep.scrollIntoView({ block: 'nearest', behavior: A.fast ? 'auto' : 'smooth' }) } catch (_) { /* old browsers */ } }
  if (o.trait) toast(A.root, '+ ' + o.trait)
  A.emit('life', { ci, event: S.i, option: i, bars: after })
  L.next.disabled = false
}

export function lifeScreen(A, args) {
  const ci = args.ci || 0
  const events = A.theme.chapters[ci].events
  const root = el('div', 'ga-screen ga-life')
  root.innerHTML = lifeFrame(A, ci)
  const S = { i: 0, picked: false, gone: false }
  const next = root.querySelector('[data-bot="next"]')
  const L = { root, S, events, ci, next }
  const pick = (i) => lifePick(A, L, i)
  const show = () => {
    S.picked = false
    next.disabled = true
    const box = root.querySelector('[data-ga="event"]')
    box.innerHTML = eventHtml(A, ci, events[S.i], lifeBars(A))
    box.parentNode.scrollTop = 0
    box.querySelectorAll('[data-bot="opt"]').forEach((b) => b.addEventListener('click', () => pick(+b.getAttribute('data-i'))))
  }
  next.addEventListener('click', () => {
    if (!S.picked || S.gone) { A.sound.deny(); return }
    A.sound.tap()
    S.i++
    if (S.i < events.length) return show()
    S.gone = true
    return A.done(args.node)
  })
  root.querySelector('[data-bot="exit"]').addEventListener('click', () => { S.gone = true; A.go('path') })
  show()
  return {
    el: root,
    next() {
      if (S.gone) return null
      if (S.picked) return next
      const bars = lifeBars(A)
      const i = events[S.i].options.findIndex((o) => canPick(bars, o.need))
      return root.querySelector('[data-bot="opt"][data-i="' + Math.max(0, i) + '"]')
    },
    key(e) {
      const n = parseInt(e.key, 10)
      if (n >= 1 && n <= 3) { const b = root.querySelector('[data-bot="opt"][data-i="' + (n - 1) + '"]'); if (b) b.click() } else if (e.key === 'Enter') next.click()
      else if (e.key === 'Escape') A.go('path')
    },
  }
}
function moveBars(A, root, before, after) {
  A.theme.life.bars.forEach((b) => {
    const li = root.querySelector('[data-bar="' + b.key + '"]')
    if (!li) return
    const d = after[b.key] - before[b.key]
    li.querySelector('.ga-bar-track i').style.width = after[b.key] + '%'
    li.querySelector('.ga-bar-val').textContent = String(after[b.key])
    const tag = li.querySelector('.ga-bar-delta')
    tag.textContent = d ? (d > 0 ? '+' : '') + d : ''
    tag.className = 'ga-bar-delta' + (d > 0 ? ' is-up' : d < 0 ? ' is-down' : '')
  })
}
