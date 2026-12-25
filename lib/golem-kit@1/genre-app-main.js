// genre-app-main.js: the engine of game-like apps (genre-app), loaded by the entry genre-app.js (see there for the
// API). Kept apart from the entry so a module that fails to load can be retried and reported (final check 11.12.2026).
// Needs golem-kit.js loaded before it (window.Golem). No Phaser, no canvas. Progress in Golem.store 'app:v1'.
// Test hooks: Golem.test.state, Golem.test.focus (lesson, mistake, chest, last, final), Golem.test.autoplay.
// Events for the bot and tests: game.on('answer' | 'lesson' | 'chapter' | 'choice' | 'final' | 'screen', fn).
import { normalizeTheme } from './genre-app-theme.js'
import { makeT } from './genre-app-i18n.js'
import { buildNodes, signatureOf, loadSave, emptySave, SAVE_KEY, SAVE_MAX, withDone, withDay, withXp, withWords, withSeen, sizeOf, dayOf, fillVars, heroAt, growsAfter, currentIndex } from './genre-app-run.js'
import { cssVars, fontsOf, fontFaces, preloadFont, lettersOk, chapterFill } from './genre-app-look.js'
import { CSS_BASE } from './genre-app-css.js'
import { CSS_SCREENS } from './genre-app-css-screens.js'
import { CSS_MORE } from './genre-app-css-more.js'
import { CSS_FIT } from './genre-app-css-fit.js'
import { makeSound } from './genre-app-sound.js'
import { charSvg, charFace } from './genre-app-art-animals.js'
import { sceneSvg } from './genre-app-art-places.js'
import { el } from './genre-app-ui.js'
import { preloadPics } from './genre-app-art-items.js'
import { homeScreen, talkScreen, choiceScreen } from './genre-app-screens.js'
import { pathScreen } from './genre-app-path.js'
import { lessonScreen } from './genre-app-lesson.js'
import { resultScreen, chestScreen, pageScreen, grownScreen, albumScreen, finalScreen } from './genre-app-reward.js'
import { runBot, markNext } from './genre-app-bot.js'
import { examScreen, examResultScreen, lifeScreen, examDone } from './genre-app-screens2.js'
import { makeClass } from './genre-app-class.js'
import { useArt } from './genre-app-art-hook.js'
import { guardPictures } from './genre-app-files.js'
import { themeProblems } from './genre-app-check.js'
import { watchMore } from './genre-app-fit.js'
import { watchStart } from './genre-app-start.js'
import './genre-app-i18n2.js'
import './genre-app-ex-pick.js'
import './genre-app-ex-build.js'
import './genre-app-ex-match.js'
import './genre-app-ex-sound.js'
import './genre-app-ex-type.js'
import './genre-app-ex-more.js'
import './genre-app-art-more.js'

export const FOCUS = ['lesson', 'mistake', 'chest', 'last', 'final', 'exam', 'life']
const SCREENS = { home: homeScreen, path: pathScreen, talk: talkScreen, choice: choiceScreen, lesson: lessonScreen, result: resultScreen,
  chest: chestScreen, page: pageScreen, grown: grownScreen, album: albumScreen, final: finalScreen, exam: examScreen, examres: examResultScreen, life: lifeScreen }

function injectCss(theme) {
  const f = fontsOf(theme.font)
  let st = document.getElementById('ga-style')
  if (!st) { st = document.createElement('style'); st.id = 'ga-style'; document.head.appendChild(st) }
  st.textContent = fontFaces(f.keys) + CSS_BASE + CSS_SCREENS + CSS_MORE + CSS_FIT
  preloadFont(f.keys[0])
  return f
}
function layoutOf() {
  const w = window.innerWidth, h = window.innerHeight
  if (w >= 1024 && h >= 560) return 'pc'
  return w > h && h < 560 ? 'land' : 'phone'
}

/** Shared context of every screen. */
function makeContext(G, theme, warnings, o) {
  const fonts = injectCss(theme)
  const root = el('div', 'ga' + (theme.kids ? ' ga-kids' : '') + ' ga-look-' + theme.look + ' ga-aud-' + theme.audience + ' ga-font-' + theme.font + (theme.klass && theme.klass.big ? ' ga-big' : ''))
  const vars = Object.assign(cssVars(theme), { '--font-head': '"' + fonts.head + '"', '--font-text': '"' + fonts.text + '"' })
  Object.keys(vars).forEach((k) => root.style.setProperty(k, vars[k]))
  document.documentElement.style.setProperty('--bg', vars['--bg'])
  document.body.classList.add('ga-app')
  document.body.appendChild(root)
  const nodes = buildNodes(theme)
  const sig = signatureOf(nodes)
  const handlers = {}
  const A = {
    G, theme, warnings, nodes, root, fonts, t: makeT(theme.lang, theme.say),
    lang: theme.lang, kids: theme.kids, adults: theme.audience === 'adults', calm: theme.look === 'calm' || theme.look === 'night' || theme.audience === 'adults',
    sound: makeSound(G, theme), save: emptySave(sig), screenName: '', current: null, nodeId: '', fontOk: null, fast: false, finalShown: false, step: null,
    on(name, fn) { if (typeof fn === 'function') (handlers[name] = handlers[name] || []).push(fn) },
    emit(name, data) { (handlers[name] || []).forEach((fn) => { try { fn(data) } catch (e) { console.error('genre-app: game.on(' + name + ') failed', e) } }) },
  }
  A.layout = layoutOf()
  root.classList.add('ga-' + A.layout)
  try { A.save = loadSave(G.store.get(SAVE_KEY, null), nodes, sig) } catch (e) { console.warn('genre-app: saved progress unreadable, started fresh', e) }
  if (o.fresh) A.save = emptySave(sig)
  helpers(A)
  return A
}
function helpers(A) {
  const th = A.theme
  A.commit = (next) => {
    let s = next
    while (sizeOf(s) > SAVE_MAX && s.words.length) s = Object.assign({}, s, { words: s.words.slice(Math.ceil(s.words.length / 4)) })
    A.save = s
    try { A.G.store.set(SAVE_KEY, s) } catch (e) { console.warn('genre-app: progress not saved', e) }
  }
  A.text = (s) => fillVars(s, Object.assign({ name: th.hero.name }, A.save.vars))
  A.fill = (ci) => chapterFill((th.chapters[ci] || th.chapters[0] || { color: 'lavender' }).color, th.look)
  A.scene = (ci, cls) => { const ch = th.chapters[ci] || th.chapters[0]; return sceneSvg(ch ? ch.place : 'meadow', A.fill(ci), th.look, cls) }
  A.hero = (ci) => heroAt(th, ci == null ? 0 : ci)
  A.char = (spec, mood, opts) => charSvg(spec, mood, Object.assign({ accent: th.accent || '' }, opts))
  A.face = (spec, mood) => charFace(spec, mood, { accent: th.accent || '' })
  A.who = (key, ci) => {
    if (key === 'hero') return A.hero(ci)
    if (key === 'guide') return th.guide
    return th.cast[key] || null
  }
  A.nameOf = (key, ci) => { const c = A.who(key, ci); return c ? A.text(c.name) : '' }
  A.nodeIndex = () => currentIndex(A.nodes, A.save.done)
  A.go = (name, args) => go(A, name, args)
  A.open = (node, extra) => openNode(A, node, extra)
  A.done = (node, info) => nodeDone(A, node, info || {})
  A.afterReward = (ci) => afterReward(A, ci)
  A.growsAfter = (ci) => growsAfter(th, ci)
  A.sceneAt = (place, ci) => sceneSvg(place, A.fill(ci), th.look)
  A.examDone = (args, res, L) => examDone(A, args, res, L)
  A.klass = makeClass(A)
  A.art = useArt(A)
}

function go(A, name, args) {
  const make = SCREENS[name] || SCREENS.path
  if (A.current && A.current.destroy) { try { A.current.destroy() } catch (e) { console.error('genre-app: screen cleanup failed', e) } }
  if (A.stopMore) { A.stopMore(); A.stopMore = null }
  // toasts of the last screen go with it (a cards note stayed over the next scene, final check 11.12.2026)
  A.root.querySelectorAll('.ga-screen,.ga-modal,.ga-toast,.ga-confetti').forEach((n) => n.remove())
  A.screenName = name
  A.step = null
  try {
    A.current = make(A, args || {})
    A.root.appendChild(A.current.el)
    if (A.current.mounted) A.current.mounted()
    A.stopMore = watchMore(A.current.el)
  } catch (e) {
    console.error('genre-app: screen ' + name + ' failed', e)
    if (name !== 'path') return go(A, 'path')
  }
  A.emit('screen', { name })
  return A.current
}

function openNode(A, node, extra) {
  if (!node) return A.go('path')
  A.nodeId = node.id
  const ch = A.theme.chapters[node.ci]
  if (node.kind === 'talk') return A.go('talk', { ci: node.ci, lines: ch.intro, then: () => A.done(node) })
  if (node.kind === 'lesson') return A.go('lesson', { ci: node.ci, li: node.li, node, mistake: !!(extra && extra.mistake) })
  if (node.kind === 'choice') return A.go('choice', { ci: node.ci, node })
  if (node.kind === 'life') return A.go('life', { ci: node.ci, node })
  if (node.kind === 'exam') return A.go('exam', { node })
  if (node.kind === 'reward') return A.go(A.theme.rewards === 'page' ? 'page' : 'chest', { ci: node.ci, node })
  return A.go('final', { node })
}

function nodeDone(A, node, info) {
  let s = withDay(withDone(A.save, node.id, info.stars || 1, A.nodes), dayOf())
  if (info.xp) s = withXp(s, info.xp)
  if (info.words) s = withWords(s, info.words)
  A.commit(s)
  const i = A.nodes.findIndex((n) => n.id === node.id)
  const next = A.nodes[i + 1]
  if (node.kind === 'talk') return next && (next.kind === 'lesson' || next.kind === 'life') && !A.save.seen.path ? A.open(next) : A.go('path')
  if (node.kind === 'lesson') { A.emit('lesson', { id: node.id, stars: info.stars, xp: info.xp }); return null }
  if (node.kind === 'reward') { A.emit('chapter', { ci: node.ci }); return A.afterReward(node.ci) }
  return A.go('path')
}

function afterReward(A, ci) {
  const ch = A.theme.chapters[ci]
  const toGrown = () => (A.growsAfter(ci) ? A.go('grown', { ci }) : A.go('path'))
  if (ch && ch.outro.length) return A.go('talk', { ci, lines: ch.outro, then: toGrown })
  return toGrown()
}

/** Leave the kit title screen at once: the app home is the first screen (section 11). The kit pause card
 *  (Esc, a hidden tab, iOS pagehide) is closed the same way for the whole visit: an app has nothing to pause,
 *  progress is already saved, and the card's "main menu" would leave a hidden title screen behind. */
function skipKitTitle(G) {
  const close = () => { if (document.querySelector('.golem-screen.golem-start, .golem-screen.golem-pause')) { try { G.screens.close() } catch (e) { console.warn('genre-app: kit screen not closed', e) } } }
  const mo = new MutationObserver(close)
  mo.observe(document.body, { childList: true })
  close()
}

function focusTo(A, name) {
  const th = A.theme, N = A.nodes
  const doneUpTo = (pred) => { let s = A.save; N.forEach((n) => { if (pred(n)) s = withDone(s, n.id, 3, N) }); A.commit(withSeen(s, 'path')) }
  if (name === 'lesson' || name === 'mistake') { const n = N.find((x) => x.kind === 'lesson'); return n ? A.open(n, { mistake: name === 'mistake' }) : A.go('path') }
  if (name === 'chest') { doneUpTo((n) => n.ci === 0 && n.kind !== 'reward'); return A.open(N.find((n) => n.id === 'c0-r')) }
  if (name === 'last') { doneUpTo((n) => n.ci < th.chapters.length - 1); return A.go('path') }
  if (name === 'final') { doneUpTo((n) => n.kind !== 'final'); return A.open(N.find((n) => n.kind === 'final')) }
  const nth = /^(exam|life|lesson)(\d*)$/.exec(String(name || ''))
  if (nth && (nth[1] !== 'lesson' || nth[2])) {
    // 'life2', 'exam3', 'lesson4': the n-th node of that kind (1 when no number), earlier nodes done
    const all = N.filter((n) => n.kind === nth[1])
    const at = N.indexOf(all[Math.max(1, Number(nth[2]) || 1) - 1])
    if (at < 0) return A.go('path')
    doneUpTo((n) => N.indexOf(n) < at)
    return A.open(N[at])
  }
  return A.go('home')
}

/** Start the app. opts: { theme, fresh, focus }; started(ok) is told whether the first screen was drawn.
 *  Returns the game object with on(), state(), theme and warnings. */
export function app(opts, started) {
  const o = opts || {}
  const G = globalThis.Golem
  if (!G || !G.store) throw new Error('genre-app needs golem-kit.js first: <script src="/lib/golem-kit@1/golem-kit.js"></script>')
  const { theme, warnings } = normalizeTheme(o.theme)
  if (warnings.length) console.warn('genre-app theme notes (' + warnings.length + '):\n- ' + warnings.join('\n- '))
  guardPictures(document)
  const A = makeContext(G, theme, warnings, o)
  A.problems = themeProblems(theme, A.nodes)
  // an app without exercises is broken: an error, so the self-check of the game fails and names the cause
  A.problems.forEach((p) => console.error('genre-app: ' + p))
  document.documentElement.lang = theme.lang
  document.title = theme.title
  window.addEventListener('resize', () => {
    const l = layoutOf()
    if (l === A.layout) return
    A.root.classList.remove('ga-' + A.layout); A.layout = l; A.root.classList.add('ga-' + l)
    if (A.current && A.current.relayout) A.current.relayout()
  })
  document.addEventListener('keydown', (e) => { if (A.current && A.current.key) A.current.key(e) })
  A.root.addEventListener('pointerdown', () => A.sound.music(), { once: true })
  lettersOk(A.fonts.text, theme.lang).then((ok) => { A.fontOk = ok; if (!ok) console.warn('genre-app: the font lacks letters of ' + theme.lang) })
  if (o.fresh) { try { G.store.set(SAVE_KEY, undefined) } catch (e) { console.warn('genre-app: could not clear progress', e) } }
  skipKitTitle(G)
  G.flow({ title: theme.title, lang: theme.lang, orientation: false, start() { /* the app home is the first screen */ } })
  testHooks(G, A)
  const first = () => (o.focus && (FOCUS.includes(o.focus) || /^(exam|life|lesson)\d{1,2}$/.test(o.focus)) ? focusTo(A, o.focus) : A.go('home'))
  // theme art files: the first screen waits until they load or fail (4 s at most), so the hero is drawn once
  if (A.art) A.art.ready.then(first, first); else first()
  setTimeout(() => preloadPics(picsOf(theme)), 300)
  // the first screen must appear: a start that drew nothing is tried once more, then reported
  watchStart({ drawn: () => A.root.isConnected && !!A.root.querySelector('.ga-screen'), start: () => { if (!A.root.isConnected) document.body.appendChild(A.root); first() },
    done: (ok) => { if (typeof started === 'function') started(ok) } })
  const game = { theme, warnings, on: A.on, state: () => stateOf(A), focus: (n) => focusTo(A, n), reset: () => { A.commit(emptySave(A.save.sig)); A.go('home') }, bot: (skill) => runBot(A, skill, null), mark: (skill) => markNext(A, skill),
    autoplay: (bot) => runBot(A, bot && bot.skill != null ? bot.skill : 1, bot) }
  return game
}
/** Every picture id a theme names (fields pic, at any depth), for preloading. */
function picsOf(theme) {
  const out = [], seen = new Set()
  const walk = (v, depth) => {
    if (!v || typeof v !== 'object' || depth > 8 || seen.has(v)) return
    seen.add(v)
    if (typeof v.pic === 'string') out.push(v.pic)
    Object.keys(v).forEach((k) => walk(v[k], depth + 1))
  }
  walk(theme, 0)
  return out.slice(0, 200)
}
function stateOf(A) {
  const node = A.nodes.find((n) => n.id === A.nodeId)
  return { screen: A.screenName, chapter: node ? node.ci : null, node: A.nodeId, step: A.step, streak: A.current && A.current.streak != null ? A.current.streak : 0,
    xp: A.save.xp, stars: Object.values(A.save.done).reduce((a, b) => a + b, 0), fontOk: A.fontOk, warnings: A.warnings.length, final: A.finalShown,
    bars: Object.assign({}, A.save.bars), teams: A.save.teams.slice() }
}
function testHooks(G, A) {
  if (!G.test) return
  try {
    G.test.state(() => stateOf(A))
    FOCUS.forEach((n) => G.test.focus(n, () => focusTo(A, n)))
    G.test.autoplay(async (bot) => runBot(A, bot && bot.skill != null ? bot.skill : 1, bot))
  } catch (e) { console.warn('genre-app: test hooks not set', e) }
}

