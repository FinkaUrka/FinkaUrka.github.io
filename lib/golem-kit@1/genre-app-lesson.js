// Lesson screen of the game-like app engine (genre-app): top bar with progress and series, the chapter strip
// with the hero, the task line, the guide with the question bubble, the exercise, the Check button and the
// answer sheet that never hides the right answer (sections 7.5, 7.6, 8).
import { el, button, bubble, makeSheet, toast, confirmBox } from './genre-app-ui.js'
import { esc } from './genre-app-art-places.js'
import { picHtml, icon } from './genre-app-art-items.js'
import { lessonStart, lessonStep, lessonDone, lessonAnswer, lessonNext, lessonResult, progressOf } from './genre-app-run.js'
import { exercise, INSTANT, REVIEW, mulberry, hashStr } from './genre-app-steps.js'
import { tapEl, wait, actorCls } from './genre-app-screens.js'

const KICKER = { learn: 'newWord', choose: 'pickAnswer', pics: 'pickAnswer', truth: 'trueFalse', many: 'pickAll', odd: 'pickOdd', build: 'buildWord',
  order: 'putOrder', pairs: 'matchPairs', sort: 'sortThem', letters: 'findLetter', where: 'wherePos', hear: 'hearIt',
  type: 'typeIt', cards: 'flipCards', dialog: 'chatIt', timeline: 'putDates' }
// Question of steps that often come without one: the kicker line says it in the bubble.
const ASK_DEFAULT = { learn: 'learnSay', cards: 'cardsSay', dialog: 'chatSay' }

function questionHtml(A, step) {
  const raw = step.type === 'learn' ? A.t('learnSay') : step.q || A.t(ASK_DEFAULT[step.type] || KICKER[step.type] || 'pickAnswer', { name: A.nameOf(step.who || 'guide') })
  const safe = esc(A.text(raw))
  return step.gap ? safe.replace(/_{3,}/, '<span class="ga-gap" data-ga="gap">&nbsp;</span>') : safe
}
function stripHtml(A, ci, mood) {
  // PC: the chapter place with the hero standing in it (a tall picture). Phone and lying down: a composed banner, the
  // hero's face in a round frame, the chapter name and the place as a quiet backdrop. A thin slice of the whole scene
  // with a tiny hero read as a random crop with cut heads (final check 11.12.2026). The place is a whole small picture
  // in a rounded frame at the right, as on the path banner: a faded slice of it behind the text read as a random dark
  // cut of a window (second fix 11.12.2026).
  const hero = A.hero(ci)
  const ch = A.theme.chapters[ci] || { title: '' }
  // when the hero is the guide, the guide already stands beside the question: the strip shows the place and its picture
  const actor = A.theme.heroIsGuide ? '' : '<div class="ga-actor' + actorCls(hero) + '">' + A.char(hero, mood, { cls: A.adults ? 'ga-still' : '' }) + '</div>'
  const pic = ch.pic || (ch.reward && ch.reward.pic)
  const badge = A.theme.heroIsGuide ? (pic ? '<span class="ga-strip-face is-pic">' + picHtml(pic) + '</span>' : '') : '<span class="ga-strip-face is-' + mood + '">' + A.face(hero, mood) + '</span>'
  const sub = A.t('chapter', { n: ci + 1 }) + (ch.sub ? ' · ' + A.text(ch.sub) : '')
  return '<div class="ga-strip-full">' + A.scene(ci, 'is-mid') + actor + '</div>' +
    '<div class="ga-strip-band">' + badge + '<span class="ga-strip-t"><small>' + esc(sub) + '</small><b>' + esc(A.text(ch.title)) + '</b></span>' +
    '<span class="ga-strip-art">' + A.scene(ci, 'ga-mini') + '</span></div>'
}
function frameHtml(A, ci) {
  return '<div class="ga-lhead"><button type="button" class="ga-iconbtn is-flat" data-bot="exit" aria-label="' + esc(A.t('exit')) + '">' + icon('close') + '</button>' +
    '<div class="ga-prog" role="progressbar" aria-valuemin="0" aria-valuemax="100"><i data-ga="bar"></i></div><span class="ga-streak" data-ga="streak"></span></div>' +
    '<div class="ga-lmain"><div class="ga-lleft"><div class="ga-strip" data-ga="strip" style="--fill:' + A.fill(ci) + '">' + stripHtml(A, ci, 'idle') + '</div>' +
    '<p class="ga-kicker ga-task" data-ga="task"></p><div class="ga-ask"><div class="ga-guide" data-ga="guide"></div><div class="ga-qwrap" data-ga="q"></div></div></div>' +
    '<div class="ga-lright" data-ga="right"><div class="ga-scroll ga-exscroll" data-ga="scroll"><div class="ga-ex" data-ga="ex"></div></div>' +
    '<div class="ga-foot ga-lfoot" data-ga="foot">' + button(A.t('check'), { tone: 'main', bot: 'check', cls: 'is-off' }) + '</div></div></div>'
}

export function lessonScreen(A, args) {
  const ci = args.ci || 0, li = args.li || 0
  // an exam brings its own lesson (mixed steps of the chapters); mistakes do not come back in an exam
  const lesson = args.exam || (A.theme.chapters[ci] || { lessons: [] }).lessons[li]
  const root = el('div', 'ga-screen ga-lesson' + (args.exam ? ' is-exam' : ''))
  if (!lesson) { setTimeout(() => A.go('path'), 0); return { el: root } }
  root.innerHTML = frameHtml(A, ci)
  const $ = (k) => root.querySelector('[data-ga="' + k + '"]')
  const S = { A, args, ci, lesson, root, $, L: lessonStart(lesson.steps, Date.now(), { noRepeat: !!args.exam }), ex: null, answered: false, needsCheck: false, closed: false, praise: 0,
    rng: mulberry(A.theme.seed ^ hashStr(args.node ? args.node.id : 'l')), check: root.querySelector('[data-bot="check"]'), sheet: makeSheet($('right')) }
  S.check.addEventListener('click', () => onCheck(S))
  root.querySelector('[data-bot="exit"]').addEventListener('click', () => leaveLesson(S))
  if (A.klass) A.klass.mount(S)
  renderStep(S)
  if (args.mistake) setTimeout(() => forceMistake(S), 350)
  return {
    el: root,
    get streak() { return S.L.streak },
    destroy() { S.closed = true; if (S.ex && S.ex.destroy) S.ex.destroy(); S.sheet.destroy() },
    next: (skill) => nextLesson(S, skill),
    key(e) { keyLesson(S, e) },
  }
}

/** The cross: a lesson begun asks first, its answers are not saved (review 11.12.2026: one tap lost the lesson). */
async function leaveLesson(S) {
  const A = S.A
  A.sound.tap()
  const begun = (S.L.pos > 0 || S.L.right + S.L.mistakes > 0) && !lessonDone(S.L)
  if (begun && !A.fast) {
    const yes = await confirmBox(A.root, { title: A.t('exit'), body: A.t('leaveAsk'), yes: A.t('exit'), no: A.t('stay') })
    if (!yes || S.closed) return
  }
  S.closed = true
  A.go('path')
}

function renderStep(S) {
  const { A, $ } = S
  if (S.ex && S.ex.destroy) S.ex.destroy()
  S.ex = null
  if (lessonDone(S.L)) return finishLesson(S)
  const step = lessonStep(S.L)
  const def = exercise(step.type)
  if (!def) { S.L = lessonNext(lessonAnswer(S.L, true)); return renderStep(S) }
  S.answered = false
  S.root.classList.remove('is-answered')
  A.step = { type: step.type, n: S.L.pos + 1, total: S.L.queue.length }
  $('task').textContent = A.t(KICKER[step.type] || 'pickAnswer')
  $('guide').innerHTML = A.char(A.theme.guide, 'talk', { cls: A.adults ? 'ga-still' : '' })
  $('q').innerHTML = bubble({ html: questionHtml(A, step), tail: 'left' })
  const old = $('ex')
  const box = el('div', 'ga-ex ga-ex-' + step.type)
  box.setAttribute('data-ga', 'ex')
  old.replaceWith(box)
  $('scroll').scrollTop = 0
  $('scroll').style.paddingBottom = ''
  S.needsCheck = step.type === 'learn' || (!INSTANT.includes(step.type) && !(A.kids && (step.type === 'choose' || step.type === 'pics')))
  S.root.classList.toggle('no-check', !S.needsCheck)
  S.check.querySelector('span').textContent = A.t(step.type === 'learn' ? 'gotIt' : 'check')
  setReady(S, step.type === 'learn')
  S.ex = def.make(exCtx(S, step, box), step)
  updateHead(S)
  if (A.klass && !REVIEW.includes(step.type)) A.klass.turn(S)
  setTimeout(() => { if ($('guide')) $('guide').innerHTML = A.char(A.theme.guide, 'idle', { cls: A.adults ? 'ga-still' : '' }) }, 900)
  return S.ex
}
function setReady(S, on) {
  S.check.classList.toggle('is-off', !on)
  S.check.setAttribute('aria-disabled', on ? 'false' : 'true')
}
function exCtx(S, step, box) {
  const { A } = S
  let used = false
  return {
    A, t: A.t, lang: A.lang, kids: A.kids, sound: A.sound, step, area: box, rng: S.rng, instant: !S.needsCheck, fast: A.fast,
    ready: (on) => { if (!S.answered) setReady(S, !!on) },
    gap: (text) => { const g = S.$('gap'); if (g) { g.textContent = text || ' '; g.classList.toggle('is-full', !!text) } },
    say: (html) => { S.$('q').innerHTML = bubble({ html, tail: 'left' }) },
    finish: (ok, detail) => { if (used || S.closed) return; used = true; onAnswer(S, step, !!ok, detail || {}) },
  }
}
function onCheck(S) {
  if (S.answered || !S.ex) return
  if (S.check.classList.contains('is-off')) { S.A.sound.deny(); return }
  S.A.sound.tap()
  if (S.ex.check) S.ex.check()
}
function updateHead(S) {
  const p = Math.round(progressOf(S.L) * 100)
  S.$('bar').style.width = p + '%'
  S.root.querySelector('.ga-prog').setAttribute('aria-valuenow', String(p))
  const st = S.$('streak')
  if (!st) return // class mode shows the scoreboard instead
  st.innerHTML = S.L.streak >= 2 ? icon('flame') + '<b>' + S.L.streak + '</b>' : ''
  st.classList.toggle('is-on', S.L.streak >= 2)
}

function onAnswer(S, step, ok, detail) {
  const { A } = S
  S.answered = true
  setReady(S, false)
  S.L = lessonAnswer(S.L, ok)
  if (REVIEW.includes(step.type)) { S.L = lessonNext(S.L); A.sound.pop(); if (detail.note) toast(A.root, detail.note); return renderStep(S) }
  A.emit('answer', { ok, type: step.type, streak: S.L.streak, n: S.L.pos + 1 })
  if (A.klass) A.klass.score(S, ok)
  if (ok) A.sound.ok(S.L.streak); else A.sound.bad()
  S.$('guide').innerHTML = A.char(A.theme.guide, ok ? 'happy' : 'sad', { cls: A.adults ? 'ga-still' : '' })
  S.$('strip').innerHTML = stripHtml(A, S.ci, ok ? 'happy' : 'sad')
  updateHead(S)
  if (S.L.flash) toast(A.root, A.t('inARow', { n: S.L.flash }))
  return showSheet(S, step, ok, detail)
}
function praiseOf(S) {
  const list = S.A.t.list('praise')
  if (!list.length) return S.A.t('right')
  S.praise = (S.praise + 1 + Math.floor(S.rng() * (list.length - 1))) % list.length
  return list[S.praise]
}
function sheetBody(S, ok, detail) {
  const { A } = S
  const why = detail.why ? '<p>' + esc(A.text(detail.why)) + '</p>' : ''
  if (ok) return why || '<p>' + esc(praiseOf(S)) + '</p>'
  const r = detail.right
  const ans = r ? '<p class="ga-answer">' + (r.pic ? picHtml(r.pic) : '') + '<span>' + esc(A.text(r.text != null ? r.text : r)) + '</span></p>' : ''
  return (ans ? '<p>' + esc(A.t('answerIs')) + '</p>' + ans : '') + why
}
async function showSheet(S, step, ok, detail) {
  const { A } = S
  S.root.classList.add('is-answered')
  const opening = S.sheet.open({ tone: ok ? 'ok' : 'bad', title: ok ? A.t('right') : A.t(A.theme.kids ? 'wrongSoft' : 'wrong'), body: sheetBody(S, ok, detail), button: ok ? A.t('next') : A.t('gotIt') })
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  keepVisible(S, detail.el)
  await opening
  if (S.closed) return
  A.sound.tap()
  S.L = lessonNext(S.L)
  renderStep(S)
}
/** Scroll the exercise so the right card sits above the sheet (7.6). */
function keepVisible(S, target) {
  const scroll = S.$('scroll')
  const box = S.$('right').getBoundingClientRect()
  const h = S.sheet.height()
  const foot = S.$('foot').getBoundingClientRect().height
  scroll.style.paddingBottom = Math.max(0, h - (S.needsCheck ? foot : 0) + 12) + 'px'
  const node = target || S.$('ex').querySelector('.is-ok,.is-miss')
  if (!node) return
  const top = box.bottom - h - 10
  const r = node.getBoundingClientRect()
  if (r.bottom > top) scroll.scrollTop += r.bottom - top
  const r2 = node.getBoundingClientRect(), sTop = scroll.getBoundingClientRect().top
  if (r2.top < sTop) scroll.scrollTop -= sTop - r2.top + 4
}

function finishLesson(S) {
  if (S.closed) return
  S.closed = true
  const res = lessonResult(S.L, Date.now())
  const node = S.args.node || { id: 'c' + S.ci + '-l' + S.args.li, kind: 'lesson', ci: S.ci, li: S.args.li }
  if (S.args.exam) return S.A.examDone(S.args, res, S.L)
  S.A.done(node, { stars: res.stars, xp: res.xp, words: S.lesson.words })
  S.A.go('result', { ci: S.ci, li: S.args.li, res, node })
}
/** Focus 'mistake': answer the first exercise wrong with the same presses a person makes. */
async function forceMistake(S) {
  S.forceWrong = true
  for (let i = 0; i < 40 && !S.closed && !(S.answered && lessonStep(S.L).type !== 'learn'); i++) {
    const b = nextLesson(S, 1)
    if (b) tapEl(b)
    await wait(160)
  }
  S.forceWrong = false
}
function nextLesson(S, skill) {
  if (S.closed) return null
  if (S.cover) return S.forceWrong ? null : S.cover
  if (S.sheet.isOpen) return S.forceWrong ? null : S.sheet.el.querySelector('[data-bot="sheet"]')
  if (S.answered || !S.ex) return null
  const step = lessonStep(S.L)
  if (!step) return null
  if (step.type === 'learn') return S.check
  // skill 0: every answer wrong (checks of a failed exam); below 1: the first answer of a lesson wrong
  const right = !S.forceWrong && skill !== 0 && !(skill < 1 && S.L.right + S.L.mistakes === 0 && !REVIEW.includes(step.type))
  const el = S.ex.next ? S.ex.next(right) : null
  if (el) return el
  return S.needsCheck && !S.check.classList.contains('is-off') ? S.check : null
}
function keyLesson(S, e) {
  if (e.key === 'Escape') { if (!S.A.root.querySelector('.ga-modal')) leaveLesson(S); return null }
  if (e.key === 'Enter' && S.cover) { e.preventDefault(); return S.cover.click() }
  if (e.key === 'Enter') { e.preventDefault(); const b = S.sheet.isOpen ? S.sheet.el.querySelector('[data-bot="sheet"]') : S.check; return b && b.click() }
  if (S.answered || !S.ex) return null
  if (S.ex.key && S.ex.key(e)) return e.preventDefault()
  const n = parseInt(e.key, 10)
  if (n >= 1 && n <= 9) { const b = S.$('ex').querySelectorAll('[data-key]')[n - 1]; if (b) b.click() }
  return null
}
