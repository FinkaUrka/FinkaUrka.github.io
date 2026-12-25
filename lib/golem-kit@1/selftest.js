/*
 * golem-kit@1/selftest.js: самопроверка игры в браузере человека (docs/golem-plan.md,
 * «Самопроверка в браузере: сделано»). Её ставит golem-kit.js сразу за собой, когда у
 * адреса игры хвост #gtest=<id>&s=<секунды>&skill=<0..1>[&pass=2]: страница чата открыла
 * сборку в кадре-песочнице, бот проходит игру здесь же, на видеокарте человека, а сырые
 * данные уходят странице чата через postMessage (у кадра источник null, другого канала нет).
 * Вердикт считает сервер (scripts/golem-test-runner/verdict.mjs) той же функцией, что у
 * серверного бегуна scripts/golem-test-runner.mjs; общая часть сбора — selftest-core.js.
 *
 * Сообщения родителю: { type: 'golem-selftest', id, pass, phase, ... }
 *   phase 'ready'  — самопроверка жива (сразу, ещё до игры);
 *   phase 'step'   — step: 'start' | 'idle' | 'autoplay' | 'smoke' (подпись в окне чата);
 *   phase 'report' — pass 1: report { v, run, shots, grays, requests }; pass 2: auto | null;
 *   phase 'error'  — error: самопроверка не смогла (проверит сервер).
 *
 * Обычный скрипт: крючки ставятся до кода игры (ошибки, консоль, сеть, alert, буфер WebGL),
 * общая часть грузится ES-модулем уже после загрузки страницы.
 */
;(function (root) {
  'use strict'
  const doc = root.document
  if (!doc || root.__golemSelftest) return
  const P = parseHash(String((root.location && root.location.hash) || ''))
  if (!P) return
  Object.defineProperty(root, '__golemSelftest', { value: { id: P.id, pass: P.pass }, configurable: false })

  const now = () => root.performance.now()
  const T0 = now()
  const me = doc.currentScript
  const CORE = me && me.src ? new URL('selftest-core.js', me.src).href : ''
  const GAME = String(root.location.href).split('#')[0]
  const ORIGIN = (() => { try { return new URL(GAME).origin } catch (_) { return '' } })()

  function parseHash(h) {
    const q = new URLSearchParams(h.replace(/^#/, ''))
    const id = q.get('gtest') || ''
    if (!/^[A-Za-z0-9_-]{6,64}$/.test(id)) return null
    const s = Math.round(+q.get('s'))
    const skill = q.get('skill') == null ? 1 : +q.get('skill')
    return {
      id,
      seconds: isFinite(s) && s > 0 ? Math.min(180, Math.max(10, s)) : 45,
      skill: isFinite(skill) ? Math.min(1, Math.max(0, skill)) : 1,
      pass: q.get('pass') === '2' ? 2 : 1,
      focus: /^[A-Za-z0-9_-]{1,40}$/.test(q.get('focus') || '') ? q.get('focus') : '',
    }
  }
  function post(msg) {
    try { root.parent.postMessage(Object.assign({ type: 'golem-selftest', id: P.id, pass: P.pass }, msg), '*') } catch (_) {}
  }
  const sameGame = (u) => { try { return new URL(u, GAME).origin === ORIGIN } catch (_) { return false } }

  // ---------- крючки до кода игры ----------

  // Всё, что случилось на странице, копится здесь; наблюдатель забирает (drain) перед каждым снимком.
  const E = { errors: [], consoles: [], resources: [], http: [], failed: [], sockets: [], dialogs: 0, dcl: null, load: null }
  const MAX_EVENTS = 60
  const keep = (list, item) => { if (list.length < MAX_EVENTS) list.push(item) }

  function resourceError(t) {
    // Не загрузился файл: скрипт, картинка, стиль, звук.
    const url = t.currentSrc || t.src || t.href || ''
    if (url && !/^(data|blob):/i.test(url)) keep(E.resources, { url: String(url), tag: t.tagName })
  }
  root.addEventListener('error', (e) => {
    const t = e && e.target
    if (t && t !== root && t.tagName) return resourceError(t)
    const at = e && e.filename ? '    at ' + e.filename + ':' + (e.lineno || 0) + ':' + (e.colno || 0) : ''
    keep(E.errors, e && e.error ? e.error : { message: (e && e.message) || 'error without a description', stack: at })
  }, true)
  root.addEventListener('unhandledrejection', (e) => {
    const r = e && e.reason
    keep(E.errors, r && typeof r === 'object' ? r : { name: '', message: 'Uncaught (in promise) ' + String(r) })
  })

  // console.error: текст как у браузера и место вызова (первый кадр стека не из самопроверки).
  try {
    const orig = root.console && root.console.error
    if (typeof orig === 'function') {
      root.console.error = function () {
        try {
          const text = Array.prototype.map.call(arguments, (a) => (a instanceof Error ? (a.stack && a.stack.indexOf(a.message) >= 0 ? a.stack : a.name + ': ' + a.message) : typeof a === 'string' ? a : safeJson(a))).join(' ')
          keep(E.consoles, { text, at: caller(new Error().stack) })
        } catch (_) {}
        return orig.apply(this, arguments)
      }
    }
  } catch (_) {}
  function safeJson(v) { try { return JSON.stringify(v) } catch (_) { return String(v) } }
  function caller(stack) {
    const lines = String(stack || '').split('\n').slice(1)
    for (const l of lines) {
      const m = /(https?:\/\/[^\s()]+?):(\d+):(\d+)\)?\s*$/.exec(l)
      if (m && !/selftest(-core)?\.js$/.test(m[1])) return { url: m[1], lineNumber: +m[2] - 1 }
    }
    return null
  }

  // Сеть: ответы 400+ и обрывы fetch/XHR, сокеты (на сервере бот их закрывает — здесь только записываем).
  const nativeFetch = root.fetch
  if (typeof nativeFetch === 'function') {
    root.fetch = function (input, init) {
      const url = String((input && input.url) || input)
      return nativeFetch.apply(this, arguments).then((res) => {
        if (res && res.status >= 400) keep(E.http, { url: res.url || url, status: res.status })
        return res
      }, (err) => {
        keep(E.failed, { url, error: 'network error: ' + String((err && err.message) || err).slice(0, 80) })
        throw err
      })
    }
  }
  try {
    const X = root.XMLHttpRequest && root.XMLHttpRequest.prototype
    if (X) {
      const open = X.open
      X.open = function (m, url) {
        try {
          const xhr = this
          const u = String(url)
          xhr.addEventListener('loadend', () => {
            if (xhr.status >= 400) keep(E.http, { url: xhr.responseURL || u, status: xhr.status })
            else if (xhr.status === 0) keep(E.failed, { url: u, error: 'network error' })
          })
        } catch (_) {}
        return open.apply(this, arguments)
      }
    }
  } catch (_) {}
  try {
    const WS = root.WebSocket
    if (WS) {
      const Hooked = function (url, protocols) { keep(E.sockets, String(url)); return protocols === undefined ? new WS(url) : new WS(url, protocols) }
      Hooked.prototype = WS.prototype
      Object.assign(Hooked, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 })
      root.WebSocket = Hooked
    }
  } catch (_) {}

  // alert/confirm/prompt в песочнице молчат; бот на сервере их закрывает и записывает.
  ;['alert', 'confirm', 'prompt'].forEach((k) => {
    try { root[k] = function () { E.dialogs++; return k === 'confirm' ? false : k === 'prompt' ? null : undefined } } catch (_) {}
  })

  // Снимок холста WebGL после кадра: буфер не стирается (только в самопроверке).
  try {
    const C = root.HTMLCanvasElement && root.HTMLCanvasElement.prototype
    const getContext = C && C.getContext
    if (getContext) {
      C.getContext = function (kind, attrs) {
        if (/^(webgl2?|experimental-webgl)$/.test(String(kind))) attrs = Object.assign({}, attrs, { preserveDrawingBuffer: true })
        return getContext.call(this, kind, attrs)
      }
    }
  } catch (_) {}

  // У кадра без своего источника файлы игры чужие: картинка без CORS «пачкает» холст (снимок
  // не снять), ошибка в скрипте без CORS приходит как «Script error.». Файлам с адреса игры
  // ставим crossorigin: песочница отдаёт Access-Control-Allow-Origin (как ES-модулям и three.js).
  function cors(el, url) {
    try { if (el.getAttribute('crossorigin') == null && url && sameGame(url) && !/^(data|blob):/i.test(String(url))) el.crossOrigin = 'anonymous' } catch (_) {}
  }
  // Картинка вне страницы (new Image()) свою ошибку до окна не доносит: слушаем её саму.
  const watched = new WeakSet()
  const detached = (el) => {
    try {
      if (el.isConnected || watched.has(el)) return
      watched.add(el)
      el.addEventListener('error', () => { if (!el.isConnected) resourceError(el) })
    } catch (_) {}
  }
  ;[root.HTMLImageElement, root.HTMLScriptElement].forEach((K) => {
    try {
      const d = K && Object.getOwnPropertyDescriptor(K.prototype, 'src')
      if (!d || !d.set) return
      const img = K === root.HTMLImageElement
      Object.defineProperty(K.prototype, 'src', Object.assign({}, d, { set(v) { cors(this, v); if (img) detached(this); d.set.call(this, v) } }))
    } catch (_) {}
  })
  try {
    // Скрипты из разметки: наблюдатель срабатывает до того, как парсер запустит скрипт.
    new root.MutationObserver((list) => {
      for (const m of list) for (const n of m.addedNodes) {
        if (n.tagName === 'SCRIPT' && n.getAttribute('src') && n.type !== 'module') cors(n, n.getAttribute('src'))
      }
    }).observe(doc.documentElement, { childList: true, subtree: true })
  } catch (_) {}

  // Звук игры молчит (бот играет у человека на глазах), а запрет автозапуска — не ошибка игры.
  try {
    const M = root.HTMLMediaElement && root.HTMLMediaElement.prototype
    const play = M && M.play
    if (play) {
      M.play = function () {
        try { this.muted = true } catch (_) {}
        const p = play.apply(this, arguments)
        return p && p.catch ? p.catch((e) => { if (!e || e.name !== 'NotAllowedError') throw e }) : p
      }
    }
  } catch (_) {}

  doc.addEventListener('DOMContentLoaded', () => { E.dcl = now() })
  root.addEventListener('load', () => { E.load = now() })

  post({ phase: 'ready' })

  // ---------- прогон ----------

  let C = null // selftest-core.js
  let O = null // наблюдатель
  const left = () => T0 + P.seconds * 1000 - now()
  const alive = () => left() > 1500

  function drain() {
    for (const e of E.errors.splice(0)) O.addError('pageerror', O.describeError(e))
    for (const c of E.consoles.splice(0)) O.consoleError(c.text, c.at)
  }
  function snapshot() {
    drain()
    const snap = C.pageSnapshot()
    O.observe(snap)
    return snap
  }

  // Синтетический ввод для общего игрока (selftest-core.js): те же keyboard и mouse, что у Playwright.
  const KEYS = { Enter: ['Enter', 13], Space: [' ', 32], ArrowUp: ['ArrowUp', 38], ArrowDown: ['ArrowDown', 40], ArrowLeft: ['ArrowLeft', 37], ArrowRight: ['ArrowRight', 39], Escape: ['Escape', 27] }
  function key(type, name) {
    const k = KEYS[name] || (/^Key([A-Z])$/.test(name) ? [name.slice(3).toLowerCase(), name.charCodeAt(3)] : [name, 0])
    let ev
    try { ev = new root.KeyboardEvent(type, { key: k[0], code: name, keyCode: k[1], which: k[1], bubbles: true, cancelable: true, composed: true }) } catch (_) { return }
    try { if (ev.keyCode !== k[1]) { Object.defineProperty(ev, 'keyCode', { get: () => k[1] }); Object.defineProperty(ev, 'which', { get: () => k[1] }) } } catch (_) {}
    const a = doc.activeElement
    ;(a && a !== doc.body ? a : doc.body || doc.documentElement).dispatchEvent(ev)
  }
  const mouseAt = { x: 0, y: 0, buttons: 0 }
  function at(x, y) {
    let t = null
    try { t = doc.elementFromPoint(x, y) } catch (_) {}
    return t || doc.querySelector('canvas') || doc.body
  }
  function fire(target, type, x, y, buttons) {
    if (!target) return
    const init = {
      bubbles: true, cancelable: true, composed: true, view: root, detail: 1,
      clientX: x, clientY: y, screenX: x, screenY: y, button: 0, buttons,
      pointerId: 1, pointerType: 'mouse', isPrimary: true, pressure: buttons ? 0.5 : 0,
    }
    const K = (type.indexOf('pointer') === 0 && root.PointerEvent) || root.MouseEvent
    try { target.dispatchEvent(new K(type, init)) } catch (_) {}
  }
  let downOn = null
  const mouse = {
    async move(x, y, o) {
      const steps = Math.max(1, (o && o.steps) || 1)
      const x0 = mouseAt.x, y0 = mouseAt.y
      for (let i = 1; i <= steps; i++) {
        const px = x0 + ((x - x0) * i) / steps, py = y0 + ((y - y0) * i) / steps
        const t = at(px, py)
        fire(t, 'pointermove', px, py, mouseAt.buttons)
        fire(t, 'mousemove', px, py, mouseAt.buttons)
      }
      mouseAt.x = x; mouseAt.y = y
    },
    async down() {
      mouseAt.buttons = 1
      downOn = at(mouseAt.x, mouseAt.y)
      fire(downOn, 'pointerdown', mouseAt.x, mouseAt.y, 1)
      fire(downOn, 'mousedown', mouseAt.x, mouseAt.y, 1)
    },
    async up() {
      mouseAt.buttons = 0
      const t = at(mouseAt.x, mouseAt.y)
      fire(t, 'pointerup', mouseAt.x, mouseAt.y, 0)
      fire(t, 'mouseup', mouseAt.x, mouseAt.y, 0)
      if (downOn && (downOn === t || downOn.contains(t) || t.contains(downOn))) fire(downOn.contains(t) ? downOn : t, 'click', mouseAt.x, mouseAt.y, 0)
      downOn = null
    },
    async click(x, y, o) {
      await mouse.move(x, y)
      await mouse.down()
      await C.sleep((o && o.delay) || 0)
      await mouse.up()
    },
  }
  const page = {
    keyboard: {
      async down(k) { key('keydown', k) },
      async up(k) { key('keyup', k) },
      async press(k, o) { key('keydown', k); await C.sleep((o && o.delay) || 0); key('keyup', k) },
    },
    mouse,
    touchscreen: { tap: (x, y) => mouse.click(x, y) },
    evaluate: async (fn, arg) => fn(arg),
  }
  const R = { page, opts: { mobile: false }, sent: 0, touching: false, viewport: null, startAt: 0, inputAt: null }

  // ---------- снимки холста ----------

  const shots = {}
  // Фаза каждого снимка (scripts/golem-test-runner/phase.mjs): по ней обложка берёт только кадры из игры.
  const phases = {}
  function cardAtCentre() {
    const W = root.innerWidth, H = root.innerHeight
    const big = [...doc.querySelectorAll('canvas')].some((c) => { const r = c.getBoundingClientRect(); return r.width * r.height >= W * H * 0.4 })
    if (!big) return false
    let el = doc.elementFromPoint(W / 2, H / 2)
    if (!el || el.tagName === 'CANVAS') return false
    for (let k = 0; el && k < 8; k++, el = el.parentElement) {
      const r = el.getBoundingClientRect()
      if (r.width > W * 0.95 && r.height > H * 0.95 && !el.querySelector('button')) return false
      const b = [...el.querySelectorAll('button')].some((x) => { const q = x.getBoundingClientRect(); const cs = root.getComputedStyle(x); return q.width > 20 && q.height > 14 && cs.visibility !== 'hidden' && cs.display !== 'none' })
      if (b) return true
    }
    return false
  }
  function phaseNow() {
    try {
      const p = root.__golemProbe || {}
      if (p.screenOpen) return 'screen'
      const st = p.menu && typeof p.menu.state === 'string' ? p.menu.state : null
      if (st === 'menu' || st === 'pause' || st === 'over' || st === 'win') return st
      if (cardAtCentre()) return 'card'
      if (st === 'play') return 'play'
      if (p.loading && typeof p.loading === 'object' && !p.loading.t1) return 'load'
    } catch (_) { /* документ меняется */ }
    return 'unknown'
  }
  const grays = {}
  function bigCanvas() {
    let best = null, area = 400
    for (const c of doc.querySelectorAll('canvas')) {
      const b = c.getBoundingClientRect()
      if (b.width * b.height > area && c.width > 0 && c.height > 0) { best = c; area = b.width * b.height }
    }
    return best
  }
  function grayOf(c) {
    const g = doc.createElement('canvas')
    g.width = 160; g.height = 90
    const x = g.getContext('2d', { willReadFrequently: true })
    x.drawImage(c, 0, 0, 160, 90)
    const d = x.getImageData(0, 0, 160, 90).data
    const out = new Uint8Array(160 * 90)
    for (let i = 0; i < out.length; i++) out[i] = Math.round(0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2])
    let s = ''
    for (let i = 0; i < out.length; i += 0x2000) s += String.fromCharCode.apply(null, out.subarray(i, i + 0x2000))
    return root.btoa(s)
  }
  function jpegOf(c) {
    const w = Math.min(1280, c.width)
    const h = Math.max(1, Math.round((c.height * w) / c.width))
    const j = doc.createElement('canvas')
    j.width = w; j.height = h
    const x = j.getContext('2d')
    x.fillStyle = '#000'
    x.fillRect(0, 0, w, h)
    x.drawImage(c, 0, 0, w, h)
    // Три снимка с данными — до мегабайта (предел тела запроса у прокси): пёстрая сцена — сжатее.
    let url = ''
    for (const q of [0.82, 0.7, 0.55, 0.4]) {
      url = j.toDataURL('image/jpeg', q)
      if (url.length <= 280000) break
    }
    return url
  }
  /** Снимок сразу после кадра игры: серый образец всегда, JPEG — для start, middle, end. */
  function shot(label, grayKey) {
    return new Promise((resolve) => {
      let done = false
      const finish = () => { if (!done) { done = true; resolve() } }
      const t = setTimeout(finish, 1500)
      root.requestAnimationFrame(() => {
        clearTimeout(t)
        if (done) return
        try {
          const c = bigCanvas()
          if (c) {
            grays[grayKey || label] = grayOf(c)
            if (label) { shots[label] = jpegOf(c); phases[label] = phaseNow() }
          }
        } catch (_) { /* холст «испачкан» чужой картинкой: без снимка */ }
        finish()
      })
    })
  }

  // ---------- шаги, как у серверного бегуна ----------

  const START_WAIT_MS = 3500, SCREEN_GUARD_MS = 300, IDLE_MS = 2000, TICK_MS = 220
  const SMOKE_MIN_S = 5, SMOKE_MAX_S = 18, SMOKE_RESERVE_MS = 5000, AUTOPLAY_MAX_MS = 40000, AUTOPLAY_RESERVE_MS = 7000
  const LOAD_EXTRA_MS = 8000

  const run = {
    load: { loaded: false, timedOut: false, slow: false, ms: null },
    start: { screenSeen: false, passed: false },
    smoke: null, smokeWindow: null, autoplay: null, fps: null,
  }

  async function waitLoad() {
    const until = T0 + C.clamp(left() * 0.35, 8000, 20000)
    const nav = root.performance.getEntriesByType && root.performance.getEntriesByType('navigation')[0]
    while (E.dcl == null && doc.readyState === 'loading' && now() < until) await C.sleep(50)
    if (E.dcl == null && doc.readyState === 'loading') { run.load.timedOut = true; return false }
    if (E.dcl == null) E.dcl = (nav && nav.domContentLoadedEventEnd) || now()
    run.load.loaded = true
    const loadUntil = E.dcl + LOAD_EXTRA_MS
    while (E.load == null && doc.readyState !== 'complete' && now() < loadUntil) await C.sleep(50)
    if (E.load == null && doc.readyState === 'complete') E.load = (nav && nav.loadEventEnd) || now()
    run.load.slow = E.load == null
    run.load.ms = Math.round(E.load ?? now())
    await C.sleep(300)
    return true
  }

  async function screenGone(n, ms) {
    const until = now() + ms
    while (now() < until) {
      if (C.screenGoneInPage(n)) return true
      await C.sleep(120)
    }
    return false
  }
  async function closeOne(n) {
    const sel = '.golem-screen[data-golem-runner="' + n + '"] .golem-btn'
    const ways = [
      () => page.keyboard.press('Enter'),
      () => page.keyboard.press('Space'),
      async () => {
        const b = doc.querySelector(sel)
        if (!b) return
        const r = b.getBoundingClientRect()
        await mouse.click(r.left + r.width / 2, r.top + r.height / 2, { delay: 0 })
      },
    ]
    for (const way of ways) {
      await C.soft(way(), 2500)
      if (await screenGone(n, 900)) return true
    }
    return false
  }
  /** Пройти экраны набора (старт, правила) — до трёх подряд. true — экранов не осталось. */
  async function closeScreens() {
    for (let i = 1; i <= 3; i++) {
      if (!C.markScreenInPage(i)) return true
      await C.sleep(SCREEN_GUARD_MS)
      if (!(await closeOne(i))) return false
      await C.sleep(300)
    }
    return !C.markScreenInPage(9)
  }
  async function waitScreen(ms) {
    const until = now() + ms
    let snap = null
    while (now() < until) {
      snap = snapshot()
      if (snap.screen) break
      // Цикл набора крутится, а экрана нет — игра без стартового экрана.
      if ((snap.probe && snap.probe.frames || 0) > 90) break
      await C.sleep(150)
    }
    return snap
  }
  async function passStart() {
    post({ phase: 'step', step: 'start' })
    const snap = await waitScreen(Math.min(START_WAIT_MS, Math.max(1000, left() / 5)))
    run.start = snap && snap.screen ? { screenSeen: true, passed: await closeScreens() } : { screenSeen: false, passed: true }
    R.startAt = now()
  }

  /** 2 с без ввода: игра не должна проиграться сама; заодно видно, меняется ли картинка без нас. */
  async function idle() {
    post({ phase: 'step', step: 'idle' })
    await shot(null, 'idle0')
    let until = now() + IDLE_MS
    let late = false
    while (now() < until && alive()) {
      const snap = snapshot()
      const stuck = run.start.screenSeen && !run.start.passed
      if (!late && !stuck && (snap.screen === 'start' || snap.screen === 'show')) {
        // Стартовый экран появился позже (игра грузила ресурсы): проходим и считаем заново.
        late = true
        run.start = { screenSeen: true, passed: await closeScreens() }
        R.startAt = now()
        O.firstOver = O.firstWin = null
        await shot(null, 'idle0')
        until = now() + IDLE_MS
        continue
      }
      await C.sleep(200)
    }
    await shot('start')
  }

  async function autoplay() {
    post({ phase: 'step', step: 'autoplay' })
    const ms = C.clamp(left() - AUTOPLAY_RESERVE_MS, 4000, AUTOPLAY_MAX_MS)
    const before = snapshot()
    const t0 = now()
    if (R.inputAt == null) R.inputAt = t0
    const go = C.probeAutoplay(Object.assign({ timeoutMs: ms }, P.skill === 1 ? null : { skill: P.skill }, P.focus ? { focus: P.focus } : null)).catch((e) => ({ result: 'error', error: C.firstLine(e && e.message) }))
    const first = await Promise.race([go.then(() => 'done'), C.sleep(Math.min(ms / 2, 10000)).then(() => 'mid')])
    if (first === 'mid') await shot('middle')
    const r = await C.attempt(go, Math.max(1000, ms + 5000 - (now() - t0)))
    const seconds = C.round1((now() - t0) / 1000)
    if (!shots.middle) await shot('middle')
    const after = snapshot()
    run.autoplay = 'value' in r
      ? C.normalizeAutoplay(r.value, seconds, before, after, O.where)
      : { result: 'timeout', seconds, reports: [], finalState: (after.probe && after.probe.state) ?? null }
    await shot('end')
    run.fps = C.fpsBetween(before, after, now() - t0)
  }

  async function smoke() {
    post({ phase: 'step', step: 'smoke' })
    const seconds = C.clamp(Math.floor((left() - SMOKE_RESERVE_MS) / 1000), SMOKE_MIN_S, SMOKE_MAX_S)
    const before = snapshot()
    const sent0 = R.sent
    const hud0 = O.hudDomChanges
    if (R.inputAt == null) R.inputAt = now()
    R.viewport = { width: root.innerWidth || 1280, height: root.innerHeight || 720 }
    const player = await C.createDesktopPlayer(R)
    const t0 = now()
    const end = t0 + seconds * 1000
    let tick = 0
    let mid = false
    while (now() < end && alive()) {
      const t = now()
      await C.soft(player.step(tick++), 2500)
      snapshot()
      if (!mid && now() >= t0 + seconds * 500) { mid = true; await shot('middle') }
      await C.sleep(TICK_MS - (now() - t))
    }
    await C.soft(player.stop(), 2000)
    const after = snapshot()
    await shot('end')
    const pb = before.probe
    const pa = after.probe
    const since = (t) => (t == null ? null : C.round1(Math.max(0, t - R.startAt) / 1000))
    run.smokeWindow = { before: C.probeLite(before), after: C.probeLite(after), hud: O.hudDomChanges - hud0 }
    run.smoke = {
      seconds: C.round1((now() - t0) / 1000),
      inputs: pa && pa.inputs != null ? pa.inputs - ((pb && pb.inputs) ?? 0) : R.sent - sent0,
      sent: R.sent - sent0,
      hudChanges: pa && pa.hud && pa.hud.changes != null ? Math.max(0, pa.hud.changes - ((pb && pb.hud && pb.hud.changes) ?? 0)) : O.hudDomChanges - hud0,
      gameOverAt: since(O.firstOver),
      winAt: since(O.firstWin),
      reacted: null,
    }
    run.fps = C.fpsBetween(before, after, now() - t0)
  }

  /** Не загрузился файл: статус спрашиваем отдельным запросом (у кадра без источника его иначе не узнать). */
  async function resourceErrors() {
    if (typeof nativeFetch !== 'function') return
    const seen = new Set()
    for (const r of E.resources.slice(0, 8)) {
      if (seen.has(r.url)) continue
      seen.add(r.url)
      const res = await C.attempt(nativeFetch.call(root, r.url, { cache: 'no-store' }), 2500)
      if ('value' in res && res.value.status >= 400) keep(E.http, { url: r.url, status: res.value.status })
      else if (!('value' in res)) keep(E.failed, { url: r.url, error: 'failed to load (' + r.tag.toLowerCase() + ')' })
    }
  }
  function foreign() {
    const out = new Set()
    const add = (u) => {
      try {
        const x = new URL(u, GAME)
        if (/^(https?|wss?):$/.test(x.protocol) && x.origin !== ORIGIN && out.size < 30) out.add(x.href.slice(0, 200))
      } catch (_) {}
    }
    try { root.performance.getEntriesByType('resource').forEach((e) => add(e.name)) } catch (_) {}
    E.sockets.forEach(add)
    return [...out]
  }
  const ms0 = (t) => (t == null ? null : Math.max(0, Math.round(t - T0)))
  const uniq = (list, key) => { const s = new Set(); return list.filter((x) => { const k = key(x); if (s.has(k)) return false; s.add(k); return true }) }

  async function report() {
    drain()
    await resourceErrors()
    const probe = O.lastProbe
    return {
      v: 1,
      run: {
        mobile: false,
        durationMs: Math.round(now() - T0),
        load: {
          loaded: run.load.loaded, timedOut: run.load.timedOut, slow: run.load.slow, ms: run.load.ms,
          httpErrors: uniq(E.http, (h) => h.url).slice(0, 20).map((h) => ({ url: C.cut(h.url, 300), status: h.status })),
          failed: uniq(E.failed, (f) => f.url).slice(0, 20).map((f) => ({ url: C.cut(f.url, 300), error: C.cut(f.error, 120) })),
        },
        dialogs: E.dialogs,
        errors: O.errors,
        start: run.start,
        times: { start: ms0(R.startAt || null), input: ms0(R.inputAt), over: ms0(O.firstOver), win: ms0(O.firstWin) },
        smoke: run.smoke,
        smokeWindow: run.smokeWindow,
        fps: run.fps,
        autoplay: run.autoplay,
        probe: !!probe,
        touchShown: !!(probe && probe.touchShown),
      },
      shots,
      phases,
      grays,
      requests: foreign(),
    }
  }

  async function firstPass() {
    if (!(await waitLoad())) return post({ phase: 'report', report: await report() })
    await passStart()
    if (alive()) await idle()
    if (O.lastProbe && O.lastProbe.hasAutoplay && alive()) await autoplay()
    // Автопроход упал — играем руками, если время есть: его сбой ещё не значит, что игра не играется.
    const fell = run.autoplay && run.autoplay.result === 'error' && left() > SMOKE_MIN_S * 1000 + SMOKE_RESERVE_MS
    if ((!run.autoplay || fell) && alive()) await smoke()
    if (!shots.end) await shot('end')
    post({ phase: 'report', report: await report() })
  }

  /** Проход «средне» после перезагрузки: стартовый экран и автопроход с мастерством P.skill. */
  async function skillPass() {
    if (!(await waitLoad())) return post({ phase: 'report', auto: null })
    const snap = await waitScreen(START_WAIT_MS)
    if (snap && snap.screen && !(await closeScreens())) return post({ phase: 'report', auto: null })
    await C.sleep(300)
    if (!alive() || !(O.lastProbe && O.lastProbe.hasAutoplay)) return post({ phase: 'report', auto: null })
    post({ phase: 'step', step: 'autoplay' })
    const ms = C.clamp(left() - AUTOPLAY_RESERVE_MS, 4000, AUTOPLAY_MAX_MS)
    const t0 = now()
    const r = await C.attempt(C.probeAutoplay(Object.assign({ timeoutMs: ms, skill: P.skill }, P.focus ? { focus: P.focus } : null)), ms + 5000)
    const after = snapshot()
    post({ phase: 'report', auto: C.skillAutoplay('value' in r ? r.value : null, C.round1((now() - t0) / 1000), after) })
  }

  let started = false
  function start() {
    if (started) return
    started = true
    if (!CORE) return post({ phase: 'error', error: 'no selftest-core.js address' })
    import(CORE).then((m) => {
      C = m
      O = C.createObserver(GAME, now)
      return P.pass === 2 ? skillPass() : firstPass()
    }).catch((e) => post({ phase: 'error', error: String((e && e.message) || e).slice(0, 200) }))
  }
  if (doc.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', start)
    // DOMContentLoaded держит медленный скрипт игры: тогда начинаем сами, waitLoad это и запишет.
    setTimeout(start, 8000)
  } else start()
})(typeof window !== 'undefined' ? window : this)
