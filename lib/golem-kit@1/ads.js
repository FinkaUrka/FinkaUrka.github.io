/*
 * golem-kit@1/ads.js: реклама за награду, одна функция для всех площадок (14.12.2026).
 *
 *   <script>window.GOLEM_ADS = { yandex: 'R-M-1234567-1' }</script>   номер блока из кабинета рекламы; нет: тестовая реклама
 *   <script src="/lib/golem-kit@1/ads.js"></script>                    после golem-kit.js (и yandex.js, если он есть)
 *
 *   Golem.ads.reward('revive')  обещание true, только если ролик досмотрен. Не бросает, второй показ разом не начнёт.
 *   Golem.ads.ready             реклама есть прямо сейчас; false: кнопку прячем
 *   Golem.ads.on(fn)            сказать, когда ready поменялось; fn зовётся и сразу
 *   Golem.ads.busy              ролик идёт. Golem.loop и набор стоят сами, свой цикл и таймеры игра останавливает по busy
 *
 * Где что: в APK модуль Яндекса (scripts/golem-apk/android/ads), в Яндекс Играх их SDK (yandex.js), в предпросмотре,
 * в опубликованной игре (/play/) и на своей машине окно-заглушка: автор проверяет кнопки до настоящей рекламы (Дима 15.12).
 * На чужих сайтах рекламы нет, ready всегда false.
 * kids: true в GOLEM_ADS: игра для детей, сеть не собирает данные игрока.
 */
(function (root) {
  'use strict'
  const G = root.Golem = root.Golem || {}
  if (G.ads) return
  const doc = root.document
  const loc = root.location || {}
  const conf = (root.GOLEM_ADS && typeof root.GOLEM_ADS === 'object') ? root.GOLEM_ADS : {}
  const UNIT_RE = /^R-M-\d{3,12}-\d{1,6}$/
  // Тестовый блок Яндекса: ролик есть всегда, денег не приносит.
  const DEMO_UNIT = 'demo-rewarded-yandex'
  // Не загрузилось: пробуем реже и реже. Сразу повторять запрос сеть просит не делать.
  const RETRY_S = [15, 30, 60, 120, 300]
  const STUB_S = 3
  const WORDS = {
    ru: { title: 'Здесь будет реклама', wait: 'Награда через', take: 'Забрать награду', close: 'Закрыть без награды' },
    en: { title: 'An ad will be here', wait: 'Reward in', take: 'Take the reward', close: 'Close without the reward' },
    pt: { title: 'Aqui vai um anúncio', wait: 'Recompensa em', take: 'Pegar a recompensa', close: 'Fechar sem recompensa' },
  }
  const warn = (where, e) => { try { console.warn('[golem] ads.' + where, e) } catch (_) { /* без консоли */ } }
  const word = () => WORDS[String((doc.documentElement && doc.documentElement.lang) || 'ru').slice(0, 2).toLowerCase()] || WORDS.en

  // ---------- игра молчит, пока идёт ролик ----------

  const core = () => (G.sound && G.sound._core) || null
  let quieted = [], wasMuted = null, pace = null
  // Окно заглушки и ролик Яндекс Игр страницу не прячут, и мир под ними шёл бы дальше. Скорость времени читают и Golem.loop, и look3d.
  function freeze() { if (G.time) { pace = G.time.base; G.time.base = 0 } }
  function unfreeze() { if (G.time && pace !== null) { G.time.base = pace; pace = null } }
  const seen = () => doc.visibilityState !== 'hidden'
  // Игрок ушёл из приложения посреди ролика: в фоне звук не будим.
  function wake() { const c = core(); try { if (c && seen()) c.wake() } catch (e) { warn('sound', e) } }
  function quiet() {
    const c = core()
    // Глушим, а не усыпляем: уснувший звук на видимой странице набор сам же и разбудит. Выбор игрока в Golem.store не трогаем.
    try {
      if (c && c.A) {
        wasMuted = c.A.muted
        c.A.muted = true
        const g = c.A.master && c.A.master.gain
        if (g) { g.cancelScheduledValues(0); g.setValueAtTime(0, c.A.ctx.currentTime) }
      }
    } catch (e) { warn('sound', e) }
    try {
      quieted = [].slice.call(doc.querySelectorAll('audio,video')).filter((m) => !m.paused)
      quieted.forEach((m) => m.pause())
    } catch (e) { warn('media', e) }
  }
  function loud() {
    const c = core()
    try {
      if (c && c.A && wasMuted !== null) { c.A.muted = wasMuted; wasMuted = null }
    } catch (e) { warn('sound', e) }
    wake()
    quieted.forEach((m) => { try { const p = m.play(); if (p && p.catch) p.catch(() => {}) } catch (e) { warn('media', e) } })
    quieted = []
  }
  // Ролик закрывает игру целиком, и для неё это «свернули»: набор поставил бы паузу, и после рекламы игрок видел бы меню.
  function muffle(e) {
    const back = !busy && Date.now() < calm && seen()
    if (!busy && !back) return
    e.stopImmediatePropagation()
    if (back) wake()
  }
  let calm = 0
  ;['visibilitychange', 'pagehide', 'pageshow'].forEach((t) => root.addEventListener(t, muffle, true))

  // ---------- площадки: { ready(), show() → true | false } ----------

  /** APK: мост Capacitor к AdsPlugin.java. Ролик готовим заранее, иначе игрок ждал бы после нажатия. */
  function nativeAds() {
    const bridge = root.Capacitor
    if (!bridge || !bridge.nativePromise) return null
    if (bridge.isPluginAvailable && !bridge.isPluginAvailable('GolemAds')) return null
    const call = (name, o) => bridge.nativePromise('GolemAds', name, o || {})
    const unit = UNIT_RE.test(String(conf.yandex || '')) ? conf.yandex : DEMO_UNIT
    let have = false, loading = false, fails = 0, timer = 0
    function load() {
      if (have || loading) return
      root.clearTimeout(timer)
      loading = true
      call('load', { unit, kids: conf.kids === true }).then(() => { have = true; fails = 0 }, (e) => {
        warn('load', e && e.message)
        timer = root.setTimeout(load, RETRY_S[Math.min(fails++, RETRY_S.length - 1)] * 1000)
      }).then(() => { loading = false; changed() })
    }
    root.addEventListener('online', () => { fails = 0; load() })
    load()
    return {
      ready: () => have,
      show: () => {
        have = false
        const next = () => { load(); changed() }
        return call('show').then((r) => { next(); return !!(r && r.rewarded) }, (e) => { next(); throw e })
      },
    }
  }

  /** Яндекс Игры: ролик готовит их SDK сам. */
  function yandexAds(sdk) {
    if (!sdk || !sdk.adv || !sdk.adv.showRewardedVideo) return null
    return {
      ready: () => true,
      show: () => new Promise((done, fail) => {
        // Их счётчик игры: на время ролика игра стоит.
        const play = (on) => { try { const g = sdk.features && sdk.features.GameplayAPI; if (g) g[on ? 'start' : 'stop']() } catch (e) { warn('gameplay', e) } }
        let won = false
        play(false)
        sdk.adv.showRewardedVideo({ callbacks: {
          onRewarded: () => { won = true },
          onClose: () => { play(true); done(won) },
          onError: (e) => { play(true); fail(e) },
        } })
      }),
    }
  }

  /** Предпросмотр и своя машина: окно вместо ролика, чтобы проверить кнопки и награды. */
  function stubAds() {
    const bot = (root.navigator && root.navigator.webdriver) || /[#&]gtest=/.test(String(loc.hash || ''))
    if (bot) return { ready: () => true, show: () => new Promise((done) => root.setTimeout(() => done(true), 300)) }
    return { ready: () => true, show: stubWindow }
  }
  function stubWindow() {
    return new Promise((done) => {
      const w = word()
      const box = doc.createElement('div')
      box.className = 'golem-ui golem-ad'
      box.setAttribute('style', 'position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;background:#101114;color:#f2f2f2;font:600 18px/1.35 system-ui,sans-serif;text-align:center;padding:24px')
      const line = (text) => { const p = doc.createElement('div'); p.textContent = text; box.appendChild(p); return p }
      const button = (text, bright, fn) => {
        const b = doc.createElement('button')
        b.type = 'button'
        b.textContent = text
        b.setAttribute('style', 'min-height:44px;padding:10px 22px;border-radius:10px;border:1px solid #5a5d66;cursor:pointer;font:600 16px system-ui,sans-serif;' + (bright ? 'background:#f2f2f2;color:#101114' : 'background:transparent;color:#c9cbd1'))
        b.addEventListener('click', (e) => { e.stopPropagation(); fn() })
        box.appendChild(b)
        return b
      }
      let left = STUB_S, timer = 0
      const end = (won) => { root.clearInterval(timer); box.remove(); done(won) }
      line(w.title)
      const count = line(w.wait + ' ' + left)
      const close = button(w.close, false, () => end(false))
      // Касания окна не уходят в игру под ним.
      ;['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup'].forEach((t) => box.addEventListener(t, (e) => e.stopPropagation()))
      doc.body.appendChild(box)
      timer = root.setInterval(() => {
        if (--left > 0) { count.textContent = w.wait + ' ' + left; return }
        root.clearInterval(timer)
        count.remove()
        close.remove()
        button(w.take, true, () => end(true))
      }, 1000)
    })
  }

  // Метка GOLEM_APP есть только на первой странице, мост Capacitor на всех. Адрес в приложении тоже localhost: без моста вторая страница сошла бы за предпросмотр.
  const bridge = root.Capacitor
  const inApp = !!((root.GOLEM_APP && root.GOLEM_APP.platform === 'android') || (bridge && bridge.isNativePlatform && bridge.isNativePlatform()))
  // Предпросмотр и опубликованная игра (/play/<код>/) на нашем адресе: окно-заглушка, автор проверяет кнопки и награды.
  const preview = /^(?:localhost|127\.0\.0\.1)$/.test(loc.hostname || '') ||
    /(?:^|\.)neirosetusercontent\.com$/.test(loc.hostname || '')

  // ---------- что видит игра ----------

  let ads = null, busy = false, said = null
  const heard = []
  const isReady = () => { try { return !!ads && !busy && ads.ready() } catch (e) { warn('ready', e); return false } }
  function changed() {
    const now = isReady()
    if (now === said) return
    said = now
    heard.slice().forEach((fn) => { try { fn(now) } catch (e) { warn('on', e) } })
  }
  function start(x) { ads = x; changed() }

  G.ads = {
    get ready() { return isReady() },
    get busy() { return busy },
    /** Площадка: 'app' | 'yandex' | 'test' | 'none'. */
    where: 'none',
    on(fn) {
      heard.push(fn)
      try { fn(isReady()) } catch (e) { warn('on', e) }
      return () => { const i = heard.indexOf(fn); if (i >= 0) heard.splice(i, 1) }
    },
    reward(place) {
      if (!isReady()) return Promise.resolve(false)
      busy = true
      changed()
      quiet()
      freeze()
      let shown
      try { shown = Promise.resolve(ads.show(place)) } catch (e) { shown = Promise.reject(e) }
      return shown.then((won) => won === true, (e) => { warn('show', e && (e.message || e)); return false }).then((won) => {
        busy = false
        // Событие «игра снова видна» приходит уже после закрытия ролика.
        calm = Date.now() + 1000
        unfreeze()
        loud()
        changed()
        return won
      })
    },
  }

  if (inApp) {
    const a = nativeAds()
    if (a) { G.ads.where = 'app'; start(a) }
  } else if (preview) { G.ads.where = 'test'; start(stubAds()) }
  else if (G.yandex && G.yandex.sdk) G.yandex.sdk.then((sdk) => { const a = yandexAds(sdk); if (a) { G.ads.where = 'yandex'; start(a) } }).catch((e) => warn('yandex', e))
})(window)
