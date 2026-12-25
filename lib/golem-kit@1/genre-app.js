// genre-app.js: engine of game-like apps for free Golem games (lessons on a chapter path with a story, a growing
// hero, rewards and an album). The agent writes DATA (a theme), the engine draws every screen.
//   import { app } from '/lib/golem-kit@1/genre-app.js'
//   app({ theme: { lang: 'ru', title: '...', audience: 'kids', hero: {...}, chapters: [...] } })
// or, as the page of a Golem game does it (nothing static that can fail before the engine watches the start):
//   import('/lib/golem-kit@1/genre-app.js').then((m) => m.app({ theme: () => import('./js/theme.js') }))
// A theme given as a function is loaded by the engine next to its own modules: a theme file that did not come is a
// failure of the start like any other (reload once, then a message), never a black page (check 11.12.2026).
// Needs golem-kit.js loaded before it (window.Golem). No Phaser, no canvas. Progress in Golem.store 'app:v1'.
// Test hooks: Golem.test.state, Golem.test.focus (lesson, mistake, chest, last, final), Golem.test.autoplay.
// Events for the bot and tests: game.on('answer' | 'lesson' | 'chapter' | 'choice' | 'final' | 'screen', fn).
//
// This file is only the entry and has NO static imports on purpose. The engine is genre-app-main.js with about forty
// modules. When one of them failed to load (a busy server, a flaky phone network) the whole page stayed black, with
// no screen and no error the self-check could see (final check 11.12.2026). Here the engine loads with one retry,
// the start is watched (genre-app-start.js), a page that still has no screen reloads once and then shows a message
// with a Reload button. Every failure goes to console.error, so the server check of the game sees it.

export const FOCUS = ['lesson', 'mistake', 'chest', 'last', 'final', 'exam', 'life']
// The engine must be in after LOAD_MS. A slow phone network that is still bringing files gets LOAD_MORE_MS more each
// time, up to LOAD_MAX_MS in all (check 11.12.2026: at 150 kbit/s the app gave up at 15 s while it was still loading).
// A file that hangs stops the progress, so the hang is still caught about LOAD_MORE_MS after the last file came.
export const LOAD_MS = 15000
export const LOAD_MORE_MS = 10000
export const LOAD_MAX_MS = 90000
export const RELOAD_KEY = 'genre-app:reload'
// The message of a page whose engine did not load: it cannot come from the engine dictionaries, they did not load either.
export const FAIL_TEXT = {
  ru: ['Приложение не загрузилось', 'Проверьте интернет и попробуйте ещё раз.', 'Обновить'],
  en: ['The app did not load', 'Check the connection and try again.', 'Reload'],
  pt: ['O aplicativo não carregou', 'Verifique a conexão e tente de novo.', 'Recarregar'],
  kk: ['Қосымша жүктелмеді', 'Интернетті тексеріп, қайта көріңіз.', 'Жаңарту'],
}

function loadMain() {
  return import('./genre-app-main.js').catch((e) => {
    console.error('genre-app: engine modules did not load, trying again', e)
    // a fresh address: a browser may keep a failed module under its old one
    return new Promise((r) => setTimeout(r, 700)).then(() => import(new URL('./genre-app-main.js?retry=' + Date.now(), import.meta.url).href))
  })
}

function sessionFlag(env, v) {
  try {
    const st = env.session
    if (!st) return null
    if (v === undefined) return st.getItem(RELOAD_KEY)
    if (v) st.setItem(RELOAD_KEY, v); else st.removeItem(RELOAD_KEY)
  } catch (_) { /* no session storage: no reload, the message shows at once */ }
  return null
}

/** The page has no screen: reload once (the session remembers it), then a message with a Reload button. */
function failPage(env, lang, why) {
  console.error('genre-app: the app did not start: ' + why)
  if (env.session && !sessionFlag(env)) { sessionFlag(env, String(Date.now())); env.reload(); return 'reload' }
  const doc = env.doc
  if (!doc || !doc.body) return 'message'
  const docLang = String((doc.documentElement && doc.documentElement.lang) || '').slice(0, 2)
  const tx = FAIL_TEXT[lang] || FAIL_TEXT[docLang] || FAIL_TEXT.en
  const box = doc.createElement('div')
  box.className = 'ga-bootfail'
  box.setAttribute('role', 'alert')
  box.setAttribute('style', 'position:fixed;inset:0;z-index:20000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;'
    + 'padding:24px;background:#fff8ef;color:#2b2233;font:600 18px/1.4 system-ui,sans-serif;text-align:center')
  const head = doc.createElement('b'), line = doc.createElement('span'), btn = doc.createElement('button')
  head.setAttribute('style', 'font-size:24px')
  btn.type = 'button'
  btn.setAttribute('style', 'min-height:52px;padding:0 32px;border:0;border-radius:16px;background:#7c4dbb;color:#fff;font:800 18px system-ui,sans-serif;cursor:pointer')
  head.textContent = tx[0]; line.textContent = tx[1]; btn.textContent = tx[2]
  btn.addEventListener('click', () => { sessionFlag(env, ''); env.reload() })
  box.append(head, line, btn)
  doc.body.appendChild(box)
  return 'message'
}

/** A light page with a spinner while the engine loads (instead of the black page of the kit), shown after a short delay. */
function splash(env) {
  const doc = env.doc
  if (!doc || !doc.body || !doc.createElement) return () => {}
  const box = doc.createElement('div')
  box.className = 'ga-boot'
  box.setAttribute('aria-hidden', 'true')
  box.setAttribute('style', 'position:fixed;inset:0;z-index:5;display:grid;place-items:center;background:#fff8ef;opacity:0;transition:opacity .3s')
  box.innerHTML = '<svg width="56" height="56" viewBox="0 0 56 56"><circle cx="28" cy="28" r="22" fill="none" stroke="#e8dccb" stroke-width="7"/>'
    + '<circle cx="28" cy="28" r="22" fill="none" stroke="#7c4dbb" stroke-width="7" stroke-linecap="round" stroke-dasharray="40 140">'
    + '<animateTransform attributeName="transform" type="rotate" from="0 28 28" to="360 28 28" dur="1s" repeatCount="indefinite"/></circle></svg>'
  const show = (env.later || setTimeout)(() => { doc.body.appendChild(box); (globalThis.requestAnimationFrame || setTimeout)(() => { box.style.opacity = '1' }) }, 400)
  return () => { clearTimeout(show); box.remove() }
}

/** Files the page has fully received so far (the progress of a slow load); 0 where the browser cannot tell. */
function filesLoaded() {
  try {
    const perf = globalThis.performance
    return perf && typeof perf.getEntriesByType === 'function' ? perf.getEntriesByType('resource').length : 0
  } catch (_) { return 0 }
}

/** The theme of a module: export const THEME, export default, or the module object itself when it is a theme. */
export function themeOfModule(m) {
  const t = m && typeof m === 'object' ? (m.THEME || m.default || ((m.chapters || m.title || m.words) ? m : null)) : null
  if (!t || typeof t !== 'object') throw new Error('the theme file has no export const THEME = {...}')
  return t
}

/** The game object handed out at once; it answers from the engine once that is in. */
function lazyGame(o) {
  const waiting = []
  const g = {
    main: null, theme: o.theme && typeof o.theme === 'object' ? o.theme : {}, warnings: [],
    on(name, fn) { if (g.main) g.main.on(name, fn); else waiting.push([name, fn]) },
    state: () => (g.main ? g.main.state() : { screen: 'loading', chapter: null, node: '', step: null, streak: 0, xp: 0, stars: 0, final: false }),
    focus: (n) => (g.main ? g.main.focus(n) : null),
    reset: () => (g.main ? g.main.reset() : null),
    bot: (skill) => (g.main ? g.main.bot(skill) : Promise.resolve('lose')),
    mark: (skill) => (g.main ? g.main.mark(skill) : false),
    attach(m) { g.main = m; g.theme = m.theme; g.warnings = m.warnings; waiting.splice(0).forEach(([n, fn]) => m.on(n, fn)) },
  }
  return g
}

/** The engine module and the theme together; a theme given as a function (its file) loads next to the engine. */
function loadAll(o, load) {
  if (typeof o.theme !== 'function') return load().then((m) => [m, o])
  const theme = Promise.resolve().then(() => o.theme()).then(themeOfModule, (e) => {
    throw new Error('the theme file did not load: ' + (e && e.message ? e.message : e))
  })
  return Promise.all([load(), theme]).then(([m, t]) => [m, Object.assign({}, o, { theme: t })])
}

/**
 * Start with a loader of the engine module (tests pass their own). env: { G, doc, session, reload, later, progress }.
 * Returns the game object.
 */
export function bootApp(opts, load, env) {
  const o = opts || {}
  const G = env.G
  if (!G || !G.store) throw new Error('genre-app needs golem-kit.js first: <script src="/lib/golem-kit@1/golem-kit.js"></script>')
  let lang = o.theme && typeof o.theme === 'object' && typeof o.theme.lang === 'string' ? o.theme.lang : ''
  const game = lazyGame(o)
  globalThis.__app = game
  const both = loadAll(o, load)
  const loaded = both.then(([m]) => m)
  loaded.catch(() => { /* reported once below, by the start */ })
  // the kit may ask for the state or the bot right after the page load: answer until the engine is in
  if (G.test) {
    try {
      G.test.state(() => game.state())
      FOCUS.forEach((n) => G.test.focus(n, () => loaded.then(() => game.focus(n))))
      G.test.autoplay((bot) => loaded.then(() => (game.main ? game.main.autoplay(bot) : 'lose')))
    } catch (e) { console.warn('genre-app: early test hooks not set', e) }
  }
  let over = false
  const hideSplash = splash(env)
  const fail = (why) => { if (!over) { over = true; hideSplash(); failPage(env, lang, why) } }
  const later = env.later || setTimeout
  const progress = env.progress || filesLoaded
  let files = progress(), waited = LOAD_MS, timer = 0
  const watch = () => {
    if (game.main || over) return
    const now = progress()
    if (now > files && waited < LOAD_MAX_MS) { files = now; waited += LOAD_MORE_MS; timer = later(watch, LOAD_MORE_MS); return }
    fail('the engine did not load in ' + waited / 1000 + ' s')
  }
  timer = later(watch, LOAD_MS)
  both.then(([m, oo]) => {
    if (over) return
    clearTimeout(timer)
    hideSplash()
    if (oo.theme && typeof oo.theme.lang === 'string') lang = oo.theme.lang
    try {
      game.attach(m.app(oo, (ok) => { if (ok) sessionFlag(env, ''); else fail('no first screen') }))
    } catch (e) {
      console.error('genre-app: the engine failed to start', e)
      fail('the engine failed to start: ' + (e && e.message ? e.message : e))
    }
  }, (e) => { clearTimeout(timer); fail('engine modules or theme failed: ' + (e && e.message ? e.message : e)) })
  return game
}

/**
 * Start the app. opts: { theme, fresh, focus }; theme is the theme object or a function that imports its file
 * (() => import('./js/theme.js')). Returns the game object with on(), state(), theme and warnings.
 */
export function app(opts) {
  let session = null
  try { session = globalThis.sessionStorage || null } catch (_) { session = null }
  return bootApp(opts, loadMain, { G: globalThis.Golem, doc: globalThis.document, session, reload: () => globalThis.location.reload() })
}

export default app
