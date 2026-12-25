// Bot of the game-like app engine (genre-app). runBot presses the same elements a person does, screen by
// screen, until the finale (Golem.test.autoplay). simulate walks a theme without a DOM through the same run
// model (tests): every node, every step with its right answer, the choices and the rewards.
import { answerOf2 } from './genre-app-steps2.js'
import { REVIEW } from './genre-app-steps.js'
import { applyChange, canPick, startBars } from './genre-app-theme2.js'
import { themeProblems } from './genre-app-check.js'
import { buildNodes, signatureOf, emptySave, lessonStart, lessonStep, lessonDone, lessonAnswer, lessonNext, lessonResult, withDone, withXp, withTrait, withVars, withAlbum, withWords, withBars, sizeOf } from './genre-app-run.js'

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
function press(el) {
  try { el.scrollIntoView({ block: 'nearest' }) } catch (_) { /* old browsers: press anyway */ }
  el.click()
}
/** Mark the element a person would press now with data-ga-next (frame scripts tap it with a real touch). */
export function markNext(A, skill) {
  document.querySelectorAll('[data-ga-next]').forEach((n) => n.removeAttribute('data-ga-next'))
  let el = null
  try { el = A.current && A.current.next ? A.current.next(skill == null ? 1 : skill) : null } catch (e) { console.error('genre-app: next step failed', e) }
  if (!el || el.disabled) return false
  el.setAttribute('data-ga-next', '1')
  return true
}

/** Play the app in the page until the finale. skill < 1 answers the first exercise of each lesson wrong. */
export async function runBot(A, skill, botApi) {
  const sk = typeof skill === 'number' && isFinite(skill) ? skill : 1
  // nothing to learn: never report a win for an empty app
  if (A.problems && A.problems.length) { console.error('genre-app bot: not played, ' + A.problems[0]); return 'lose' }
  A.fast = true
  const t0 = Date.now()
  try {
    for (let i = 0; i < 8000 && Date.now() - t0 < 175000; i++) {
      if (A.finalShown && A.screenName === 'final') return 'win'
      const api = A.current
      let el = null
      try { el = api && api.next ? api.next(sk) : null } catch (e) { console.error('genre-app bot: no next step on ' + A.screenName, e) }
      if (el && !el.disabled) press(el)
      await wait(el ? 70 : 40)
    }
    return 'lose'
  } finally {
    A.fast = false
  }
}

/** Right answer of a clean step, or null when the step cannot be answered (a broken step). */
export function answerOf(step) {
  if (!step || !step.type) return null
  switch (step.type) {
    case 'learn': return step.text ? true : null
    case 'choose': case 'pics': return step.a && step.a.text && step.wrong.length ? step.a.text : null
    case 'truth': case 'hear': return typeof step.a === 'boolean' ? step.a : null
    case 'many': return step.a.length >= 2 ? step.a.map((o) => o.text) : null
    case 'odd': return step.odd && step.rest.length >= 2 ? step.odd.text : null
    case 'build': return step.a ? step.a : null
    case 'order': return step.items.length >= 3 ? step.items.slice() : null
    case 'pairs': return step.pairs.length >= 2 ? step.pairs.slice() : null
    case 'sort': return step.items.every((it) => step.groups.some((g) => g.key === it.group)) && step.items.length ? step.items.map((it) => it.group) : null
    case 'letters': return String(step.word).toLowerCase().includes(String(step.letter).toLowerCase()) ? step.letter : null
    case 'where': return ['start', 'mid', 'end'].includes(step.pos) ? step.pos : null
    default: { const a = answerOf2(step); return a === undefined ? null : a }
  }
}

function playLesson(steps, skill, problems, where, opts) {
  let L = lessonStart(steps, 0, opts)
  for (let guard = 0; !lessonDone(L) && guard < 200; guard++) {
    const step = lessonStep(L)
    if (answerOf(step) === null) problems.push(where + ': step ' + step.type + ' has no answer')
    const first = L.right + L.mistakes === 0 && !REVIEW.includes(step.type)
    // skill 0: every answer wrong (a failed exam); below 1: the first answer of a lesson wrong
    L = lessonNext(lessonAnswer(L, skill !== 0 && !(skill < 1 && first)))
  }
  return Object.assign(lessonResult(L, 60000), { right: L.right })
}
/** Life events: the bot takes the first option it can afford. Returns the new save. */
function playEvents(events, save, problems, where) {
  let s = save
  events.forEach((e, i) => {
    const o = e.options.find((x) => canPick(s.bars, x.need))
    if (!o) { problems.push(where + ': event ' + i + ' has no option to pick'); return }
    s = withBars(withTrait(withVars(s, o.set), o.trait), applyChange(s.bars, o.change))
  })
  return s
}

/** Walk the whole theme without a DOM. Returns { result, save, lessons, steps, problems, maxSize }. */
export function simulate(theme, opts) {
  const skill = opts && opts.skill != null ? opts.skill : 1
  const nodes = buildNodes(theme)
  const problems = themeProblems(theme, nodes)
  let save = emptySave(signatureOf(nodes)), lessons = 0, steps = 0, maxSize = sizeOf(save)
  if (theme.life) save = withBars(save, startBars(theme.life))
  for (const n of nodes) {
    const ch = theme.chapters[n.ci]
    let stars = 1
    if (n.kind === 'lesson') {
      const l = ch.lessons[n.li]
      const res = playLesson(l.steps, skill, problems, n.id)
      lessons++; steps += l.steps.length; stars = res.stars
      save = withWords(withXp(save, res.xp), l.words)
    } else if (n.kind === 'exam') {
      const ex = n.course ? theme.exam : ch.exam
      const res = playLesson(ex.steps, skill, problems, n.id, { noRepeat: true })
      if (res.right < ex.need) problems.push(n.id + ': exam not passed, ' + res.right + ' of ' + ex.steps.length)
      lessons++; steps += ex.steps.length; stars = res.stars
    } else if (n.kind === 'life') {
      save = playEvents(ch.events, save, problems, n.id)
    } else if (n.kind === 'choice') {
      const o = ch.choice.options.find((x) => x.ok)
      if (!o) problems.push(n.id + ': no ok option')
      else save = withTrait(withVars(save, o.set), o.trait)
    } else if (n.kind === 'reward') save = withAlbum(save, 'c' + n.ci)
    save = withDone(save, n.id, stars, nodes)
    maxSize = Math.max(maxSize, sizeOf(save))
  }
  const win = nodes.length > 0 && nodes.every((n) => save.done[n.id]) && !problems.length
  return { result: win ? 'win' : 'lose', save, lessons, steps, problems, maxSize }
}
