/*
 * golem-kit@1/yandex.js: игра в каталоге «Яндекс Игры» (14.12.2026).
 *
 * Подключается после golem-kit.js, если человек просит игру для Яндекс Игр:
 *   <script src="/lib/golem-kit@1/yandex.js"></script>
 * Там: грузит их SDK (/sdk.js, адрес из документации для архива), сообщает «игра готова»
 * (LoadingAPI.ready, когда ушёл экран загрузки) и «играют / не играют» (GameplayAPI), убирает
 * меню и выделение по долгому нажатию. У нас, в APK и в файле на диске SDK нет: молчит.
 *
 * Golem.yandex.sdk   обещание: их SDK или null (реклама, покупки, таблицы: только через него);
 * Golem.yandex.lang  обещание: язык игрока ('ru', 'en', …) или null.
 *
 * Требования: https://yandex.ru/dev/games/doc/ru/concepts/requirements
 */
(function (root) {
  'use strict'
  const G = root.Golem = root.Golem || {}
  if (G.yandex) return
  const doc = root.document
  const loc = root.location || {}
  const TICK = 250
  const SDK_URL = '/sdk.js'
  // Песочница сайта, разработка, файл на диске и приложение: их SDK тут быть не может.
  const ours = !/^https?:$/.test(loc.protocol || '') ||
    /(^|\.)neirosetusercontent\.com$|^localhost$|^127\.|\.androidplatform\.net$/.test(loc.hostname || '')

  function load() {
    return new Promise((done) => {
      const s = doc.createElement('script')
      s.src = SDK_URL
      s.async = true
      s.onload = () => {
        if (!root.YaGames) return done(null)
        root.YaGames.init().then(done, (e) => { console.warn('[golem] yandex init', e); done(null) })
      }
      s.onerror = () => done(null)
      doc.head.appendChild(s)
    })
  }

  const feature = (sdk, name, method) => {
    try {
      const f = sdk.features && sdk.features[name]
      if (f && f[method]) f[method]()
    } catch (e) { console.warn('[golem] yandex ' + name + '.' + method, e) }
  }
  // Экран загрузки набора ещё на игре: «готово» сообщать рано.
  const loading = () => {
    const box = doc.querySelector('.golem-loading')
    return doc.readyState !== 'complete' || !!(box && !box.classList.contains('golem-loading-out'))
  }
  // Состояние меню набора (Golem.flow); игра без меню считается идущей.
  const playing = () => {
    const menu = root.__golemProbe && root.__golemProbe.menu
    return doc.visibilityState !== 'hidden' && (!menu || menu.state === 'play')
  }

  function watch(sdk) {
    let ready = false, on = false
    const tick = () => {
      if (!ready) {
        if (loading()) return
        ready = true
        feature(sdk, 'LoadingAPI', 'ready')
      }
      const now = playing()
      if (now === on) return
      on = now
      feature(sdk, 'GameplayAPI', on ? 'start' : 'stop')
    }
    root.setInterval(tick, TICK)
    doc.addEventListener('visibilitychange', tick)
    tick()
  }

  function page() {
    const css = doc.createElement('style')
    css.textContent = 'html,body{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;overscroll-behavior:none}input,textarea{-webkit-user-select:text;user-select:text}'
    doc.head.appendChild(css)
    doc.addEventListener('contextmenu', (e) => e.preventDefault())
  }

  const sdk = ours ? Promise.resolve(null) : load()
  G.yandex = {
    sdk,
    lang: sdk.then((s) => (s && s.environment && s.environment.i18n && s.environment.i18n.lang) || null),
  }
  sdk.then((s) => {
    if (!s) return
    page()
    watch(s)
  })
})(window)
