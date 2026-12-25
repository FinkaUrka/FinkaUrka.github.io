/*
 * golem-shot.js: a picture of the running game for the cover of a published game (Golem.shot).
 * golem-kit.js loads it next to itself inside a frame. Games do nothing.
 *
 * Asleep by default: for ordinary players it only listens for one message. Nothing is wrapped,
 * no timer runs, no canvas is read until the site page around the frame asks:
 *   { golem: 'shot-arm', v: 1 }   start keeping frames (the chat preview, the owner's game page);
 *   { golem: 'shot?', v: 1, id }  answer with a frame (arms too).
 * Answer: { golem: 'shot', v: 1, id, ok, blob, w, h, phase: 'play', source: 'live' | 'kept', ageMs, sd, now }
 * or { golem: 'shot', v: 1, id, ok: false, why, now }. now is the phase at the moment of the answer.
 *
 * Armed:
 * - requestAnimationFrame is wrapped, so a "tail" callback runs last in a frame: WebGL canvases are
 *   read there, after Phaser, three and Golem.loop have drawn (no preserveDrawingBuffer needed);
 * - the screen is drawn as a person sees it: the page through SVG foreignObject, canvases read at
 *   the end of a frame, pictures and fonts inlined as data URLs, without kit layers (screens,
 *   loading, touch pad, pause button); the HUD and engine windows stay. A browser that refuses
 *   such pictures twice gets the visible canvases only, at their places on screen;
 * - phase 'play': Golem.flow is in play, no kit screen, loading is over, no level card with a
 *   button in the middle of a big canvas. A panel with buttons that stays up most of the play
 *   time while the player keeps clicking (a turn panel over a 3D hall) is the game, not a card;
 * - nothing is kept before the player has touched the game in play (a click, a tap or a key):
 *   an idle start often shows the game's own dialog ("save found: continue / new game");
 * - after 3 s of play a frame (long side 960, JPEG 0.8) is kept every 2.5 s for the first
 *   2 minutes, then every 8 s. A flat frame is never kept;
 * - a game drawn smaller than the screen and wider than it (a 16:9 canvas on a phone held
 *   upright) is cut to its canvases, so the cover is not a thin strip on page background;
 * - text typed into fields never goes into the picture (fields keep their page defaults);
 * - asked during play, a kept frame younger than 6 s is the answer at once (a page picture
 *   can take seconds on a slow machine); on pause, in the menu or after game over the answer
 *   is the kept frame, or ok: false;
 * - a newly kept frame goes to the parent unasked (id '') at most every 20 s.
 * Off outside a frame, in recording (#grec), in the self test (#gtest) and with #gnoshot.
 */
;(function (root) {
  'use strict'
  if (!root || !root.document || root.__golemShot) return
  const doc = root.document
  const hash = (() => { try { return String((root.location && root.location.hash) || '') } catch (_) { return '' } })()
  const framed = (() => { try { return root.top !== root } catch (_) { return true } })()
  if (!framed || /[#&](?:grec=|gtest=|gnoshot(?:[=&]|$))/.test(hash)) return
  root.__golemShot = true

  const C = {
    long: 960, quality: 0.8, maxBytes: 2000000, flatSd: 6, bigShare: 0.4,
    tickMs: 1000, keepEarlyMs: 2500, keepLateMs: 8000, earlyForMs: 120000, minPlayMs: 3000, pushEveryMs: 20000,
    pageMs: 5000, inlineCount: 48, inlineBytes: 4000000, inlineOne: 1500000,
    freshKeptMs: 6000, maxScale: 2.5, gamePart: 0.12, cropGain: 1.15,
    panelShare: 0.6, panelTicks: 8, panelDecay: 0.94,
  }
  const S = {
    armed: false, timer: 0, busy: false, want: null, tailId: 0, tailAt: -1, frameT: -1,
    kept: null, keeps: 0, lastKeep: 0, lastPush: 0, playSince: 0, firstPlay: 0,
    inlineBytes: 0, css: null, pageFails: 0, pageSlow: 0, fails: [], costMs: [], syncMs: [], syncTotal: 0,
    playInputs: 0, cardNow: false, cardInputs: 0, playW: 0, cardW: 0, panelIsGame: false,
  }
  // Kit layers that are not the game: screens (start, pause, over, win, menu), loading, touch pad,
  // pause button, toasts, the turn-the-phone shield. Engine HUDs (also .golem-ui) and .golem-hud stay.
  const KIT_LAYERS = '.golem-screen,.golem-loading,.golem-touch,.golem-pausebtn,.golem-toast,.golem-cover'
  const inlined = new Map()
  const fail = (where, e) => { if (S.fails.length < 20) S.fails.push(where + ': ' + String((e && e.message) || e).slice(0, 160)) }
  let realRaf = null
  let realCancel = null

  // ---------- end of a frame ----------

  function tail() {
    S.tailId = 0
    const list = S.want
    S.want = null
    if (list) list.forEach((fn) => { try { fn() } catch (e) { fail('tail', e) } })
  }
  // Callbacks registered while frame T runs all go to the next frame: the tail moves behind them
  // only then and never further (otherwise every new frame would push it on forever).
  function placeTail() {
    if (S.tailId && S.tailAt !== S.frameT) return
    if (S.tailId) realCancel(S.tailId)
    S.tailAt = S.frameT
    S.tailId = realRaf(tail)
  }
  function wrapRaf() {
    if (realRaf || typeof root.requestAnimationFrame !== 'function' || typeof root.cancelAnimationFrame !== 'function') return
    realRaf = root.requestAnimationFrame.bind(root)
    realCancel = root.cancelAnimationFrame.bind(root)
    root.requestAnimationFrame = function (cb) {
      const id = realRaf((t) => { S.frameT = t; return cb(t) })
      if (S.want && S.tailId && S.tailAt === S.frameT) { realCancel(S.tailId); S.tailId = realRaf(tail) }
      return id
    }
  }
  // fn runs at the end of the next frame; without requestAnimationFrame (hidden tab) right away.
  function atFrameEnd(fn) {
    if (!realRaf) { fn(); return }
    ;(S.want = S.want || []).push(fn)
    placeTail()
  }

  // ---------- what is on screen ----------

  function shown(el) {
    const r = el.getBoundingClientRect()
    if (r.width < 40 || r.height < 40 || r.right <= 0 || r.bottom <= 0 || r.left >= root.innerWidth || r.top >= root.innerHeight) return null
    const cs = root.getComputedStyle(el)
    if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return null
    return { el, r, z: parseInt(cs.zIndex, 10) || 0 }
  }
  function layers() {
    const out = []
    doc.querySelectorAll('canvas').forEach((c, i) => { const l = shown(c); if (l) { l.i = i; out.push(l) } })
    return out.sort((a, b) => a.z - b.z || a.i - b.i)
  }
  function bigCanvas(list) {
    const area = root.innerWidth * root.innerHeight * C.bigShare
    return list.some((l) => l.r.width * l.r.height >= area)
  }
  function visibleBox(x) {
    const q = x.getBoundingClientRect()
    const cs = root.getComputedStyle(x)
    return q.width > 20 && q.height > 14 && cs.visibility !== 'hidden' && cs.display !== 'none'
  }
  // A level card, a bag or a dialog with a button in the middle of a big canvas: the scene is covered.
  function cardShown() {
    if (!bigCanvas(layers())) return false
    const W = root.innerWidth, H = root.innerHeight
    for (const [fx, fy] of [[0.5, 0.5], [0.5, 0.42], [0.5, 0.58]]) {
      let el = doc.elementFromPoint(W * fx, H * fy)
      if (!el || el.tagName === 'CANVAS') continue
      for (let k = 0; el && k < 8; k++, el = el.parentElement) {
        const r = el.getBoundingClientRect()
        if (r.width > W * 0.95 && r.height > H * 0.95 && !el.querySelector('button')) break
        if (Array.from(el.querySelectorAll('button')).some(visibleBox)) return true
      }
    }
    return false
  }
  function phase(withCard) {
    const P = root.__golemProbe
    if (!P) return 'unknown'
    if (P.loading && P.loading.t1 == null) return 'load'
    if (P.screenOpen) return 'screen'
    const st = P.menu && P.menu.state
    if (!st) return 'unknown'
    if (st === 'play' && withCard && !S.panelIsGame && cardShown()) return 'card'
    return String(st)
  }
  // Once a second in play: a card that is up most of the (recent) play time while the player
  // keeps pressing is the game's own panel. Weights decay, so an old level card is forgotten.
  function watchPanel() {
    const card = cardShown()
    S.cardNow = card
    S.playW = S.playW * C.panelDecay + 1
    S.cardW = S.cardW * C.panelDecay + (card ? 1 : 0)
    const share = S.cardW / S.playW
    if (share < 0.3) S.cardInputs = 0
    S.panelIsGame = S.playW >= C.panelTicks && share >= C.panelShare && S.cardInputs >= 2
  }
  // A click, a tap or a key while the game is in play (menu presses do not count).
  function onInput() {
    try {
      if (!S.armed || phase(false) !== 'play') return
      S.playInputs++
      if (S.cardNow) S.cardInputs++
    } catch (e) { fail('input', e) }
  }

  // ---------- pictures ----------

  function sheet(w, h) {
    const c = doc.createElement('canvas')
    c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h))
    return c
  }
  function pageBg() {
    const pick = (el) => { const c = el && root.getComputedStyle(el).backgroundColor; return c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c) ? c : null }
    return pick(doc.body) || pick(doc.documentElement) || '#000'
  }
  function wholeScreen() {
    return { x: 0, y: 0, w: root.innerWidth, h: root.innerHeight }
  }
  // The part of the screen the game is drawn in, when cutting to it makes the picture clearly
  // wider (a 16:9 canvas on a phone held upright); otherwise the whole screen.
  function gameArea() {
    const vw = root.innerWidth, vh = root.innerHeight
    const list = layers().filter((l) => l.r.width * l.r.height >= vw * vh * C.gamePart)
    if (!list.length) return wholeScreen()
    const x0 = Math.max(0, Math.min(...list.map((l) => l.r.left))), y0 = Math.max(0, Math.min(...list.map((l) => l.r.top)))
    const x1 = Math.min(vw, Math.max(...list.map((l) => l.r.right))), y1 = Math.min(vh, Math.max(...list.map((l) => l.r.bottom)))
    const w = x1 - x0, h = y1 - y0
    if (w < 200 || h < 120 || w / h < (vw / Math.max(1, vh)) * C.cropGain) return wholeScreen()
    return { x: x0, y: y0, w, h }
  }
  function scaleFor(list, long, box) {
    const dens = list.reduce((m, l) => Math.max(m, l.el.width / Math.max(1, l.r.width)), 1)
    return Math.min(long / Math.max(box.w, box.h, 1), dens, C.maxScale)
  }
  // Visible canvases at their places on one picture (cut to box). Runs at the end of a frame.
  function compose(long, box) {
    const list = layers()
    const k = scaleFor(list, long, box)
    const out = sheet(box.w * k, box.h * k), x = out.getContext('2d')
    x.fillStyle = pageBg(); x.fillRect(0, 0, out.width, out.height)
    list.forEach((l) => {
      try { x.drawImage(l.el, (l.r.left - box.x) * k, (l.r.top - box.y) * k, l.r.width * k, l.r.height * k) } catch (e) { fail('draw', e) }
    })
    return list.length ? out : null
  }
  // Spread of brightness on a 32x18 copy: near zero is one flat colour (blank, black, cleared).
  function spread(c) {
    const s = sheet(32, 18), x = s.getContext('2d', { willReadFrequently: true })
    x.drawImage(c, 0, 0, 32, 18)
    const d = x.getImageData(0, 0, 32, 18).data
    let sum = 0, sq = 0
    for (let i = 0; i < d.length; i += 4) { const v = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; sum += v; sq += v * v }
    const n = d.length / 4, mean = sum / n
    return Math.round(Math.sqrt(Math.max(0, sq / n - mean * mean)) * 10) / 10
  }
  function encode(c) {
    return new Promise((res) => {
      try { c.toBlob((b) => res(b || null), 'image/jpeg', C.quality) } catch (e) { fail('encode', e); res(null) }
    })
  }
  function late(p, ms, what) {
    let t = 0
    return Promise.race([p, new Promise((res) => { t = setTimeout(() => { fail(what, 'too slow'); res(null) }, ms) })]).finally(() => clearTimeout(t))
  }

  // ---------- the whole page through SVG foreignObject (games made of windows) ----------

  function readBlobUrl(blob) {
    return new Promise((res) => {
      const r = new FileReader()
      r.onload = () => res(typeof r.result === 'string' ? r.result : '')
      r.onerror = () => res('')
      r.readAsDataURL(blob)
    })
  }
  // A picture or a font as a data URL: an SVG image loads nothing from the network by itself.
  async function dataUrlOf(url) {
    if (!url || /^data:/i.test(url)) return url || ''
    if (inlined.has(url)) return inlined.get(url)
    if (inlined.size >= C.inlineCount) return ''
    let out = ''
    try {
      const res = await fetch(url, { mode: 'cors', credentials: 'omit' })
      const blob = res.ok ? await res.blob() : null
      if (blob && blob.size <= C.inlineOne && S.inlineBytes + blob.size <= C.inlineBytes) {
        out = await readBlobUrl(blob)
        S.inlineBytes += blob.size
      }
    } catch (e) { fail('inline', e) }
    inlined.set(url, out)
    return out
  }
  const URL_RE = /url\(\s*(['"]?)([^'")]+)\1\s*\)/g
  async function inlineCssUrls(text, base) {
    const found = new Map()
    text.replace(URL_RE, (m, q, u) => { if (!/^(data:|#)/i.test(u)) { try { found.set(u, new URL(u, base).href) } catch (_) {} } return m })
    const got = new Map()
    await Promise.all(Array.from(found, async ([u, abs]) => { got.set(u, await dataUrlOf(abs)) }))
    return text.replace(URL_RE, (m, q, u) => (got.get(u) ? 'url("' + got.get(u) + '")' : m))
  }
  function cssKey() {
    let n = 0
    for (const s of Array.from(doc.styleSheets)) { try { n += s.cssRules.length } catch (_) { n += 1000 } }
    return doc.styleSheets.length + ':' + n
  }
  async function sheetText(s) {
    try { return await inlineCssUrls(Array.from(s.cssRules).map((r) => r.cssText).join('\n'), s.href || doc.baseURI) } catch (_) {}
    if (!s.href) return ''
    try { return await inlineCssUrls(await (await fetch(s.href, { mode: 'cors', credentials: 'omit' })).text(), s.href) } catch (e) { fail('css', e); return '' }
  }
  async function cssText() {
    const key = cssKey()
    if (S.css && S.css.key === key) return S.css.text
    const parts = await Promise.all(Array.from(doc.styleSheets).map(sheetText))
    S.css = { key, text: parts.join('\n') }
    return S.css.text
  }
  // Ticks and choices stay as on screen; typed text does not (a name, an answer, a chat line
  // may end up in a public link preview): text fields keep what the page itself set.
  function keepFormState(src, dst) {
    const a = src.querySelectorAll('input[type=checkbox],input[type=radio]'), b = dst.querySelectorAll('input[type=checkbox],input[type=radio]')
    b.forEach((el, i) => {
      const live = a[i]
      if (live && live.checked) el.setAttribute('checked', '')
      else el.removeAttribute('checked')
    })
  }
  async function inlineImages(liveImgs, cloneImgs) {
    await Promise.all(Array.from(cloneImgs).map(async (img, i) => {
      const live = liveImgs[i]
      const src = (live && (live.currentSrc || live.src)) || ''
      img.removeAttribute('srcset')
      img.removeAttribute('loading')
      const url = await dataUrlOf(src)
      if (url) img.setAttribute('src', url)
      else img.removeAttribute('src')
      if (live) { const r = live.getBoundingClientRect(); img.style.width = r.width + 'px'; img.style.height = r.height + 'px' }
    }))
  }
  async function inlineStyleAttrs(clone) {
    const list = Array.from(clone.querySelectorAll('[style*="url("]'))
    await Promise.all(list.map(async (el) => { el.setAttribute('style', await inlineCssUrls(el.getAttribute('style') || '', doc.baseURI)) }))
  }
  function canvasesToImages(clone, live) {
    const src = doc.querySelectorAll('canvas'), dst = clone.querySelectorAll('canvas')
    dst.forEach((c, i) => {
      const img = doc.createElement('img')
      img.setAttribute('data-gshot', '')
      img.setAttribute('style', c.getAttribute('style') || '')
      img.className = c.className
      if (live[i]) img.src = live[i]
      else img.style.visibility = 'hidden'
      const r = src[i] ? src[i].getBoundingClientRect() : { width: 0, height: 0 }
      img.style.width = r.width + 'px'; img.style.height = r.height + 'px'
      c.replaceWith(img)
    })
  }
  async function cloneScene(live) {
    const t0 = performance.now()
    const clone = doc.documentElement.cloneNode(true)
    keepFormState(doc, clone)
    canvasesToImages(clone, live)
    const liveImgs = Array.from(doc.querySelectorAll('img'))
    const cloneImgs = Array.from(clone.querySelectorAll('img:not([data-gshot])'))
    clone.querySelectorAll('script,link,style,noscript,iframe,video,audio').forEach((n) => n.remove())
    blocked(t0)
    await inlineImages(liveImgs, cloneImgs.slice(0, liveImgs.length))
    clone.querySelectorAll(KIT_LAYERS).forEach((n) => n.remove())
    await inlineStyleAttrs(clone)
    return clone
  }
  // Main-thread time a shot blocks the game (the copy at frame end, the page picture), for the FPS budget.
  function blocked(t0) {
    const ms = performance.now() - t0
    S.syncTotal += ms
    if (S.syncMs.length < 40) S.syncMs.push(Math.round(ms * 10) / 10)
  }
  // At frame end only a copy (the drawing buffer is still there); the WebP encoding runs after, off the frame.
  function canvasCopy(c, k) {
    const r = c.getBoundingClientRect()
    if (r.width < 1 || r.height < 1 || c.width * c.height < 2) return null
    const s = sheet(r.width * k, r.height * k)
    s.getContext('2d').drawImage(c, 0, 0, s.width, s.height)
    return s
  }
  function copyUrl(s) {
    if (!s) return Promise.resolve('')
    return new Promise((res) => {
      try {
        s.toBlob((b) => {
          if (!b) { res(''); return }
          const rd = new FileReader()
          rd.onload = () => res(String(rd.result || ''))
          rd.onerror = () => { fail('canvas', 'read'); res('') }
          rd.readAsDataURL(b)
        }, 'image/webp', 0.85)
      } catch (e) { fail('canvas', e); res('') }
    })
  }
  // Every canvas at the end of a frame, already at the final scale k: WebP keeps the alpha of overlays.
  async function liveCanvasUrls(k) {
    const copies = await new Promise((res) => atFrameEnd(() => {
      const t0 = performance.now()
      res(Array.from(doc.querySelectorAll('canvas')).map((c) => {
        try { return canvasCopy(c, k) } catch (e) { fail('canvas', e); return null }
      }))
      blocked(t0)
    }))
    return Promise.all(copies.map(copyUrl))
  }
  async function pageShot(long, box) {
    const vw = root.innerWidth, vh = root.innerHeight
    const k = Math.min(long / Math.max(box.w, box.h, 1), C.maxScale)
    const live = await liveCanvasUrls(k)
    const clone = await cloneScene(live)
    const style = doc.createElement('style')
    style.textContent = await cssText()
    const head = clone.querySelector('head')
    if (head) head.appendChild(style); else clone.insertBefore(style, clone.firstChild)
    clone.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml')
    // A scrolled page: what is on screen, not the top of the document (fixed layers stay in place).
    const sx = Math.round(root.scrollX || 0), sy = Math.round(root.scrollY || 0)
    if (sx || sy) { clone.style.marginLeft = -sx + 'px'; clone.style.marginTop = -sy + 'px' }
    let t0 = performance.now()
    const xml = new XMLSerializer().serializeToString(clone)
    // The picture is drawn at its final scale (viewBox), so a cut-out part stays sharp.
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + Math.round(vw * k) + '" height="' + Math.round(vh * k) + '" viewBox="0 0 ' + vw + ' ' + vh + '"><foreignObject x="0" y="0" width="' + vw + '" height="' + vh + '">' + xml + '</foreignObject></svg>'
    const img = new Image()
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
    blocked(t0)
    await img.decode()
    t0 = performance.now()
    const out = sheet(box.w * k, box.h * k), x = out.getContext('2d')
    x.fillStyle = pageBg(); x.fillRect(0, 0, out.width, out.height)
    x.drawImage(img, box.x * k, box.y * k, box.w * k, box.h * k, 0, 0, out.width, out.height)
    blocked(t0)
    return out
  }
  function composeAtFrameEnd(box) {
    return new Promise((res) => atFrameEnd(() => { try { res(compose(C.long, box)) } catch (e) { fail('compose', e); res(null) } }))
  }
  // The screen now as a person sees it: the page through SVG (canvases, windows, HUD, no kit layers).
  // Where that fails twice (a browser strict about SVG pictures) or is slow six times, canvases only.
  // A slow page picture mostly waits off the main thread: one slow time uses canvases for that frame only.
  async function grab() {
    const box = gameArea()
    if (S.pageFails < 2 && S.pageSlow < 6) {
      let broke = false
      const c = await late(pageShot(C.long, box).catch((e) => { fail('page', e); broke = true; return null }), C.pageMs, 'page')
      if (c) return c
      if (broke) S.pageFails++; else S.pageSlow++
    }
    return layers().length ? composeAtFrameEnd(box) : null
  }

  // ---------- kept frame ----------

  async function frameNow() {
    const t0 = performance.now()
    const c = await grab()
    if (S.costMs.length < 40) S.costMs.push(Math.round((performance.now() - t0) * 10) / 10)
    if (!c || phase(false) !== 'play') return null
    const sd = spread(c)
    if (sd < C.flatSd) return null
    const blob = await encode(c)
    if (!blob || !blob.size || blob.size > C.maxBytes) return null
    return { blob, w: c.width, h: c.height, sd, at: Date.now() }
  }
  function remember(f) {
    // A newer frame wins unless it is much flatter than a recent kept one (a fade, a dark corridor).
    if (S.kept && f.sd < S.kept.sd * 0.6 && f.at - S.kept.at < 20000) return false
    S.kept = f
    S.keeps++
    return true
  }
  function pushKept() {
    const f = S.kept, t = Date.now()
    if (!f || t - S.lastPush < C.pushEveryMs) return
    S.lastPush = t
    post({ golem: 'shot', v: 1, id: '', ok: true, blob: f.blob, w: f.w, h: f.h, phase: 'play', source: 'kept', ageMs: t - f.at, sd: f.sd, now: phase(false) })
  }
  async function keepNow() {
    S.busy = true
    try {
      if (!S.playInputs || phase(true) !== 'play') return
      const f = await frameNow()
      if (f && remember(f)) pushKept()
    } catch (e) { fail('keep', e) } finally {
      S.busy = false
      S.lastKeep = Date.now()
    }
  }
  function keepEvery(t) {
    return S.firstPlay && t - S.firstPlay > C.earlyForMs ? C.keepLateMs : C.keepEarlyMs
  }
  function tick() {
    S.timer = setTimeout(tick, C.tickMs)
    try {
      if (S.busy || doc.visibilityState === 'hidden') return
      const t = Date.now()
      if (phase(false) !== 'play') { S.playSince = 0; return }
      watchPanel()
      if (!S.playSince) S.playSince = t
      if (!S.firstPlay) S.firstPlay = t
      if (t - S.playSince >= C.minPlayMs && t - S.lastKeep >= keepEvery(t)) keepNow()
    } catch (e) { fail('tick', e) }
  }
  function arm() {
    if (S.armed) return
    S.armed = true
    wrapRaf()
    for (const type of ['pointerdown', 'touchstart', 'keydown']) root.addEventListener(type, onInput, { capture: true, passive: true })
    S.timer = setTimeout(tick, C.tickMs)
  }

  // ---------- answers ----------

  function post(msg) {
    try { root.parent.postMessage(msg, '*') } catch (e) { fail('post', e) }
  }
  async function answer(id) {
    const now = phase(true)
    const base = { golem: 'shot', v: 1, id, now }
    try {
      let f = null, source = 'kept'
      const fresh = S.kept && Date.now() - S.kept.at <= C.freshKeptMs
      if (now === 'play' && S.playInputs && !fresh) { f = await frameNow(); source = 'live'; if (f) remember(f) }
      if (!f) { f = S.kept; source = 'kept' }
      if (!f) return Object.assign(base, { ok: false, why: now !== 'play' ? 'nothing kept' : S.playInputs ? 'no picture' : 'not played yet' })
      return Object.assign(base, { ok: true, blob: f.blob, w: f.w, h: f.h, phase: 'play', source, ageMs: Date.now() - f.at, sd: f.sd })
    } catch (e) {
      fail('answer', e)
      return Object.assign(base, { ok: false, why: String((e && e.message) || e).slice(0, 120) })
    }
  }
  root.addEventListener('message', (e) => {
    try {
      if (e.source !== root.parent) return
      const d = e.data
      if (!d || typeof d !== 'object' || d.v !== 1) return
      if (d.golem === 'shot-arm') { arm(); return }
      if (d.golem !== 'shot?') return
      arm()
      const id = typeof d.id === 'string' ? d.id.slice(0, 40) : ''
      answer(id).then(post, (err) => fail('answer', err))
    } catch (err) { fail('message', err) }
  })

  const api = {
    arm,
    /** Same answer the parent gets, without posting it. */
    take: () => { arm(); return answer('') },
    state: () => ({ armed: S.armed, phase: phase(false), inputs: S.playInputs, panelIsGame: S.panelIsGame, kept: !!S.kept, keeps: S.keeps, keptSd: S.kept ? S.kept.sd : 0, costMs: S.costMs.slice(), syncMs: S.syncMs.slice(), syncTotal: Math.round(S.syncTotal), fails: S.fails.slice() }),
  }
  try { if (root.Golem && !root.Golem.shot) root.Golem.shot = api } catch (e) { fail('expose', e) }
  root.__golemShotApi = api
})(typeof window !== 'undefined' ? window : null)
