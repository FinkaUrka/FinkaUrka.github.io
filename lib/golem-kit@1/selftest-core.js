// golem-kit@1/selftest-core.js: общая часть бота-проходчика Golem для двух мест:
//   - серверного бегуна scripts/golem-test-runner.mjs (Node и Playwright);
//   - самопроверки в браузере человека selftest.js рядом (тот же кадр-песочница, что предпросмотр).
// ES-модуль без действий при импорте. Договор отчёта: docs/golem-plan.md, «Фаза 3.5» и
// «Самопроверка в браузере: сделано». Вердикт по сырым данным считает сервер
// (scripts/golem-test-runner/verdict.mjs): здесь только сбор.
//
// Что тут:
//   - мелочи: время, текст, повторяемый случай;
//   - функции ВНУТРИ страницы: Playwright передаёт их в page.evaluate исходным текстом, поэтому
//     каждая самодостаточна и снаружи ничего не видит; самопроверка зовёт их напрямую;
//   - наблюдатель: экраны набора, счёт, ошибки, первый проигрыш и победа по снимкам журнала;
//   - игрок дымовой игры с клавиатурой и мышью; страница для него — Playwright или синтетические события.

// ---------- мелочи ----------

export const MAX_TEXT = 300

export const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)))
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
export const round1 = (n) => Math.round(n * 10) / 10
export const firstLine = (s) => String(s ?? '').split('\n').map((l) => l.trim()).find(Boolean) ?? ''

/** Одна строка без рамок Playwright (╔═╗) и лишних пробелов, не длиннее n. */
export function cut(s, n = MAX_TEXT) {
  const t = String(s ?? '').replace(/[─-╿]+/g, ' ').replace(/\s+/g, ' ').trim()
  return t.length > n ? t.slice(0, n - 1) + '…' : t
}

/** Обещание с потолком времени: { value } | { error } | { timeout: true }. Никогда не бросает. */
export async function attempt(promise, ms) {
  let timer
  const timeout = new Promise((r) => { timer = setTimeout(() => r({ timeout: true }), ms) })
  const run = Promise.resolve(promise).then((value) => ({ value }), (error) => ({ error }))
  try { return await Promise.race([run, timeout]) } finally { clearTimeout(timer) }
}

/** То же, но сразу значение: по ошибке или сроку — запасной ответ. */
export async function soft(promise, ms, fallback = null) {
  const r = await attempt(promise, ms)
  return 'value' in r ? r.value : fallback
}

/** Повторяемый «случайный» ввод (mulberry32): один и тот же прогон на одной игре. */
export function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export const pick = (rnd, list) => list[Math.floor(rnd() * list.length)]

// ---------- внутри страницы ----------

/**
 * До скриптов игры (только серверный бегун, addInitScript): счётчик кадров браузера (fps для
 * игр со своим циклом, а не Golem.loop) и без WebTransport — он ходит по QUIC мимо перехвата сети.
 */
export function pageInit() {
  try { delete window.WebTransport } catch { /* нет такого — и хорошо */ }
  try {
    let n = 0
    const t0 = performance.now()
    const tick = () => { n++; requestAnimationFrame(tick) }
    requestAnimationFrame(tick)
    Object.defineProperty(window, '__golemRunner', {
      value: Object.freeze({ raf: () => ({ n, t: performance.now() - t0 }) }),
      configurable: false, enumerable: false, writable: false,
    })
  } catch { /* кадр без window — не страшно */ }
}

/** Экран набора, счёт, кадры и журнал __golemProbe одним снимком (данные — с обрезкой). */
export function pageSnapshot() {
  const out = { screen: null, hud: null, raf: null, probe: null }
  const str = (v, n) => (typeof v === 'string' ? v : v == null ? '' : String(v)).slice(0, n)
  const num = (v) => (typeof v === 'number' && isFinite(v) ? v : null)
  const list = (v, n) => (Array.isArray(v) ? Array.prototype.slice.call(v, -n) : [])
  const head = (v, n) => (Array.isArray(v) ? Array.prototype.slice.call(v, 0, n) : [])
  const clip = (v) => {
    try {
      const s = JSON.stringify(v)
      return s === undefined ? null : s.length <= 1500 ? JSON.parse(s) : s.slice(0, 1500)
    } catch { return null }
  }
  try {
    const s = document.querySelector('.golem-screen')
    if (s) { const m = /\bgolem-(start|over|win|show)\b/.exec(s.className); out.screen = m ? m[1] : 'show' }
  } catch { /* документ меняется */ }
  try {
    const h = document.querySelector('.golem-hud')
    if (h && h.style.display !== 'none') out.hud = str(h.textContent, 200)
  } catch { /* нет счёта */ }
  try { if (window.__golemRunner) out.raf = window.__golemRunner.raf() } catch { /* нет счётчика */ }
  try {
    const p = window.__golemProbe
    if (p && typeof p === 'object') {
      const pr = {
        v: num(p.v), frames: num(p.frames), fps: num(p.fps), inputs: num(p.inputs),
        touchShown: !!p.touchShown, hasAutoplay: !!p.hasAutoplay,
        screenOpen: p.screenOpen ? str(p.screenOpen, 20) : null,
        // Ошибки набор копит до предела и дальше не пишет: первые — самые нужные.
        errors: head(p.errors, 20).map((e) => ({ msg: str(e && e.msg, 400), stack: str(e && e.stack, 600) })),
        // Экраны и отчёты набор держит окном (последние 200): новые узнаём по времени t.
        screensTotal: Array.isArray(p.screens) ? p.screens.length : 0,
        screens: list(p.screens, 40).map((x) => ({ kind: str(x && x.kind, 20), open: !!(x && x.open), t: num(x && x.t) })),
        hud: p.hud && typeof p.hud === 'object' ? { text: str(p.hud.text, 200), changes: num(p.hud.changes) } : null,
        reportsTotal: Array.isArray(p.reports) ? p.reports.length : 0,
        reports: list(p.reports, 30).map((r) => ({ event: str(r && r.event, 100), data: clip(r && r.data), t: num(r && r.t) })),
        state: null,
      }
      try { pr.state = typeof p.state === 'function' ? clip(p.state()) : null } catch { pr.state = null }
      out.probe = pr
    }
  } catch { /* журнал сломан — живём по браузеру */ }
  return out
}

/**
 * Автопроход из js/autoplay.js через журнал набора; ответ — не больше 4 КБ.
 * Аргумент — срок в мс или { timeoutMs, skill } (мастерство бота 0..1 для прохода «средне»).
 */
export async function probeAutoplay(arg) {
  const clip = (v) => {
    try {
      const s = JSON.stringify(v)
      return s === undefined ? null : s.length <= 4000 ? JSON.parse(s) : { result: 'error', error: 'the autoplay answer is larger than 4 KB' }
    } catch { return null }
  }
  const opts = arg && typeof arg === 'object' ? arg : { timeoutMs: arg }
  try {
    const run = { timeoutMs: opts.timeoutMs }
    if (opts.skill != null) run.skill = opts.skill
    if (typeof opts.focus === 'string' && opts.focus) run.focus = opts.focus
    return clip(await window.__golemProbe.runAutoplay(run)) ?? {}
  } catch (e) {
    return { result: 'error', error: String((e && e.message) || e).slice(0, 300) }
  }
}

/** Пометить открытый экран набора номером; ответ — его вид или null. */
export function markScreenInPage(id) {
  const s = document.querySelector('.golem-screen')
  if (!s) return null
  s.setAttribute('data-golem-runner', String(id))
  const m = /\bgolem-(start|over|win|show)\b/.exec(s.className)
  return m ? m[1] : 'show'
}

export function screenGoneInPage(id) {
  return !document.querySelector(`.golem-screen[data-golem-runner="${id}"]`)
}

/** Самый большой холст на странице — поле игры. */
export function canvasBoxInPage() {
  let best = null
  for (const c of document.querySelectorAll('canvas')) {
    const b = c.getBoundingClientRect()
    if (b.width * b.height > (best ? best.w * best.h : 400)) best = { x: b.left, y: b.top, w: b.width, h: b.height }
  }
  return best
}

/**
 * Видимые кнопки игры вне набора и вне форм (викторины, игры на DOM): явные
 * кнопки и элементы с курсором-рукой (карточки, клетки на div с обработчиком).
 */
export function controlsInPage() {
  const out = []
  const seen = new Set()
  const take = (el, needPointer) => {
    if (seen.has(el) || el.closest('.golem-ui') || el.closest('form') || el.tagName === 'CANVAS') return
    seen.add(el)
    const st = getComputedStyle(el)
    if (needPointer && st.cursor !== 'pointer') return
    if (st.visibility === 'hidden' || st.display === 'none' || st.pointerEvents === 'none') return
    const b = el.getBoundingClientRect()
    if (b.width < 8 || b.height < 8 || b.bottom < 0 || b.right < 0 || b.top > innerHeight || b.left > innerWidth) return
    out.push({ x: b.left + b.width / 2, y: b.top + b.height / 2 })
  }
  for (const el of document.querySelectorAll('button, [role=button], [onclick], input[type=button]')) {
    take(el, false)
    if (out.length >= 30) return out
  }
  const all = document.body ? document.body.getElementsByTagName('*') : []
  for (let i = 0; i < all.length && i < 600 && out.length < 30; i++) take(all[i], true)
  return out
}

/** Экранное управление набора: зона джойстика и центры кнопок. */
export function padInPage() {
  const layer = document.querySelector('.golem-touch')
  if (!layer || layer.style.display === 'none') return null
  const zone = layer.querySelector('.golem-zone.golem-left')
  const z = zone && zone.getBoundingClientRect()
  const buttons = [...layer.querySelectorAll('.golem-tbtn')].map((b) => {
    const r = b.getBoundingClientRect()
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
  }).filter((b) => b.x > 0 && b.y > 0)
  return { stick: z && z.width > 0 ? { x: z.left, y: z.top, w: z.width, h: z.height } : null, buttons }
}

// ---------- наблюдатель ----------

export const AUTOPLAY_RESULTS = ['win', 'lose', 'timeout', 'error', 'stuck']
export const MAX_ERRORS = 20
export const IGNORED_CONSOLE = [/^Failed to load resource/i, /ERR_BLOCKED_BY_CLIENT/, /favicon\.ico/i]
const LOC_RE = /(https?:\/\/[^\s()'"]+?):(\d+)(?::(\d+))?(?=[\s)'"]|$)/g

/** Папка и источник игры по её адресу: от них считаются пути файлов в ошибках. */
export function gamePlace(url) {
  try {
    const u = new URL(String(url || ''))
    return { base: new URL('./', u).href, origin: u.origin }
  } catch {
    return { base: '', origin: '' }
  }
}

/** Путь файла относительно папки игры: так его поймёт модель, которая писала проект. */
export function relUrl(u, place) {
  const s = String(u || '')
  if (place.base && s.startsWith(place.base)) return s.slice(place.base.length).split(/[?#]/)[0] || 'index.html'
  try { const x = new URL(s); if (place.origin && x.origin === place.origin) return x.pathname } catch { /* не адрес */ }
  return cut(s, 160)
}

/**
 * Наблюдатель прогона: ошибки (без повторов), экраны, счёт, первый проигрыш и победа.
 * url — адрес игры; now — часы прогона (мс), у бегуна Date.now, в браузере performance.now.
 */
export function createObserver(url, now = Date.now) {
  const place = gamePlace(url)
  const keys = new Set()
  const O = {
    errors: [],
    lastScreen: null, lastProbe: null, lastHud: undefined, hudDomChanges: 0, screensLastT: -1,
    firstOver: null, firstWin: null,
    rel: (u) => relUrl(u, place),
    /** Место ошибки из стека: первый кадр в файлах игры, иначе первый вообще. */
    where(text) {
      const all = [...String(text || '').matchAll(LOC_RE)]
      if (!all.length) return ''
      const own = all.find((m) => m[1].startsWith(place.base)) || all[0]
      return `${O.rel(own[1])}:${own[2]}${own[3] ? ':' + own[3] : ''}`
    },
    describeError(err) {
      const name = err?.name && err.name !== 'Error' ? err.name : ''
      const msg = firstLine(err?.message) || firstLine(err?.stack) || String(err)
      const head = name && !msg.startsWith(name) ? `${name}: ${msg}` : msg
      const loc = O.where(err?.stack)
      return loc ? `${head} (${loc})` : head
    },
    addError(source, message) {
      const text = cut(message)
      if (!text) return
      // Одна ошибка приходит до трёх раз: pageerror, console.error набора и журнал
      // набора («update: TypeError: …», «window: Uncaught …»). Ключ — голый текст.
      const key = text.replace(/\s*\([^()]*:\d+(:\d+)?\)$/, '').replace(/^\[golem-kit\][^:]*:\s*/, '')
        .replace(/^(update|render|resize|window|promise|test\.state):\s*/, '').replace(/^Uncaught\s+(\(in promise\)\s*)?/, '')
        .replace(/^[A-Za-z]*Error:\s*/, '').toLowerCase().slice(0, 160)
      if (keys.has(key)) return
      keys.add(key)
      if (O.errors.length < MAX_ERRORS) O.errors.push({ source, message: text })
    },
    /** console.error страницы; at — место вызова { url, lineNumber } (строки с нуля), если известно. */
    consoleError(text, at) {
      if (IGNORED_CONSOLE.some((re) => re.test(text))) return
      const loc = O.where(text)
      if (text.startsWith('[golem-kit]')) {
        // golem-ru-ok: прежняя русская приставка ошибки игры в наборе, сверяем и её, и английскую
        const body = firstLine(text.replace(/^\[golem-kit\]\s*(ошибка в игре:|game error:)?\s*/, ''))
        O.addError('kit', loc ? `${body} (${loc})` : body)
        return
      }
      const place2 = loc || (at?.url ? `${O.rel(at.url)}:${(at.lineNumber ?? 0) + 1}` : '')
      O.addError('console', place2 ? `${firstLine(text)} (${place2})` : firstLine(text))
    },
    /** Учесть снимок: экраны проигрыша и победы, счёт, ошибки, пойманные набором. */
    observe(snap) {
      const t = now()
      O.lastScreen = snap.screen
      const kinds = snap.screen ? [snap.screen] : []
      const p = snap.probe
      if (p) {
        O.lastProbe = p
        // Набор держит экраны окном из последних 200 записей: новые узнаём по времени.
        for (const x of p.screens) {
          if (x.t == null || x.t <= O.screensLastT) continue
          if (x.open) kinds.push(x.kind)
        }
        O.screensLastT = Math.max(O.screensLastT, ...p.screens.map((x) => x.t ?? -1))
        if (p.screenOpen) kinds.push(p.screenOpen)
        if (p.state && typeof p.state === 'object') {
          if (p.state.lost === true) kinds.push('over')
          if (p.state.won === true) kinds.push('win')
        }
        p.errors.forEach((e) => {
          const loc = O.where(e.stack)
          O.addError('kit', loc ? `${e.msg} (${loc})` : e.msg)
        })
      }
      if (kinds.includes('over') && O.firstOver == null) O.firstOver = t
      if (kinds.includes('win') && O.firstWin == null) O.firstWin = t
      if (snap.hud !== O.lastHud) {
        if (O.lastHud !== undefined) O.hudDomChanges++
        O.lastHud = snap.hud
      }
    },
  }
  return O
}

/**
 * Итог автопрохода по договору. Набор отдаёт { result, seconds, error?, stack?, note? };
 * reports (Golem.test.report за время прохода) и finalState (Golem.test.state) бот
 * берёт из журнала сам — снимками до и после. where — место ошибки (наблюдатель).
 */
export function normalizeAutoplay(v, seconds, before, after, where) {
  const o = typeof v === 'string' ? { result: v } : v && typeof v === 'object' && !Array.isArray(v) ? v : {}
  const result = AUTOPLAY_RESULTS.includes(o.result) ? o.result : 'error'
  const since = Math.max(-1, ...(before?.probe?.reports ?? []).map((r) => r.t ?? -1))
  const fresh = (after?.probe?.reports ?? []).filter((r) => (r.t ?? -1) > since)
  const out = {
    result,
    seconds: typeof o.seconds === 'number' && Number.isFinite(o.seconds) ? round1(o.seconds) : seconds,
    reports: Array.isArray(o.reports) ? o.reports.slice(0, 30) : fresh,
    finalState: o.finalState ?? after?.probe?.state ?? null,
  }
  if (result === 'error') {
    const loc = where(o.stack)
    out.error = cut(`${o.error || o.message || 'autoplay returned an unclear answer'}${loc ? ` (${loc})` : ''}`, 300)
  }
  if (typeof o.note === 'string' && o.note) out.note = cut(o.note, 200)
  if (o.usesSkill === true) out.usesSkill = true
  // Точка проверки (Golem.test.focus): имя, ok | missing | error, какие точки есть в игре.
  if (o.focus && typeof o.focus === 'object' && typeof o.focus.name === 'string') {
    const f = { name: cut(o.focus.name, 40), status: ['ok', 'missing', 'error'].includes(o.focus.status) ? o.focus.status : 'error' }
    if (Array.isArray(o.focus.points)) f.points = o.focus.points.filter((x) => typeof x === 'string').slice(0, 12).map((x) => cut(x, 40))
    if (typeof o.focus.error === 'string') f.error = cut(o.focus.error, 200)
    out.focus = f
  }
  return out
}

/** Итог прохода «средне» (без отчётов и ошибок): итог, секунды и состояние в конце. */
export function skillAutoplay(v, wallSeconds, after) {
  const o = v && typeof v === 'object' ? v : { result: 'timeout' }
  return {
    result: AUTOPLAY_RESULTS.includes(o.result) ? o.result : 'error',
    seconds: typeof o.seconds === 'number' && Number.isFinite(o.seconds) ? round1(o.seconds) : wallSeconds,
    finalState: after?.probe?.state ?? null,
  }
}

export function fpsBetween(before, after, wallMs) {
  if (!before || !after) return null
  const dt = before.raf && after.raf ? after.raf.t - before.raf.t : wallMs
  if (!(dt > 200)) return null
  const pf = (after.probe?.frames ?? 0) - (before.probe?.frames ?? 0)
  if (pf > 0) return round1((pf * 1000) / dt)
  if (before.raf && after.raf) return round1(((after.raf.n - before.raf.n) * 1000) / dt)
  return null
}

/** Что из снимка нужно, чтобы понять «игра ответила на ввод» (verdict.mjs, reaction). */
export function probeLite(snap) {
  const p = snap?.probe
  if (!p) return null
  return { inputs: p.inputs ?? null, hud: { changes: p.hud?.changes ?? null }, state: p.state ?? null, reportsTotal: p.reportsTotal ?? 0 }
}

// ---------- игрок дымовой игры: клавиатура и мышь ----------
//
// S — состояние прогона: page (Playwright или адаптер синтетических событий самопроверки
// с теми же keyboard, mouse, touchscreen, evaluate), opts.mobile, touching (палец на экране),
// sent (сколько ввода послали), viewport (размер окна; нет — по opts.mobile).

export const DESKTOP = { width: 1280, height: 720 }
export const PHONE = { width: 390, height: 844 }

/** Поле игры (самый большой холст) в пределах окна, иначе всё окно. */
export async function playArea(S) {
  const vp = S.viewport || (S.opts.mobile ? PHONE : DESKTOP)
  const box = (await soft(S.page.evaluate(canvasBoxInPage), 2000, null)) ?? { x: 0, y: 0, w: vp.width, h: vp.height }
  const x = clamp(box.x, 0, vp.width - 10)
  const y = clamp(box.y, 0, vp.height - 10)
  return { x, y, w: clamp(box.w, 10, vp.width - x), h: clamp(box.h, 10, vp.height - y) }
}
export const pointIn = (box, rnd) => ({ x: box.x + box.w * (0.1 + 0.8 * rnd()), y: box.y + box.h * (0.1 + 0.8 * rnd()) })

export async function clickControl(S, rnd) {
  if (S.touching) return
  const list = (await soft(S.page.evaluate(controlsInPage), 2000, [])) ?? []
  if (!list.length) return
  const p = pick(rnd, list)
  S.sent++
  await (S.opts.mobile ? S.page.touchscreen.tap(p.x, p.y) : S.page.mouse.click(p.x, p.y, { delay: 50 }))
}

async function mouseAction(S, box, rnd) {
  const { x, y } = pointIn(box, rnd)
  const mouse = S.page.mouse
  S.sent++
  if (rnd() < 0.5) return mouse.click(x, y, { delay: 60 })
  // Перетаскивание: «три в ряд», прицел, поворот камеры в 3D.
  const a = rnd() * Math.PI * 2
  const d = Math.min(box.w, box.h) * 0.08 + 20
  await mouse.move(x, y)
  await mouse.down()
  await mouse.move(x + Math.cos(a) * d, y + Math.sin(a) * d, { steps: 5 })
  await mouse.up()
}

/**
 * Клавиатура и мышь: держим вправо, прыгаем, жмём стрелки и действия, щёлкаем и тянем
 * по полю, жмём кнопки игры вне набора.
 */
export async function createDesktopPlayer(S) {
  const kb = S.page.keyboard
  const rnd = rng(7)
  let box = await playArea(S)
  const press = async (key, ms = 90) => { S.sent++; await kb.press(key, { delay: ms }) }
  await kb.down('ArrowRight')
  S.sent++
  return {
    async step(i) {
      if (i === 1) await press('Enter') // свой стартовый экран игры «нажмите Enter»
      if (i % 8 === 0) { await kb.up('ArrowRight'); await kb.down('ArrowRight'); S.sent++ } // пошаговым играм нужно новое нажатие
      if (i % 4 === 2) await press('Space', 120)
      else if (i % 3 === 0) await press(pick(rnd, ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']))
      if (i % 11 === 5) await press(pick(rnd, ['KeyX', 'KeyJ', 'KeyE', 'KeyZ']))
      if (i % 20 === 4) box = await playArea(S)
      if (i % 5 === 4) await mouseAction(S, box, rnd)
      if (i % 13 === 7) await clickControl(S, rnd)
    },
    async stop() { await kb.up('ArrowRight') },
  }
}
