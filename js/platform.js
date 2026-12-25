// Подстройка под правила площадки (Яндекс Игры). Подключается раньше всех библиотек.

// Политика Яндекса не пускает шрифты по data:-ссылке. Отдаём те же шрифты байтами, без загрузки по адресу.
;(() => {
  const DATA = /url\(\s*["']?data:[^,]*;base64,([A-Za-z0-9+/=]+)["']?\s*\)/
  const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer
  const Native = window.FontFace
  if (!Native) return

  // шрифт, созданный кодом
  window.FontFace = function (family, source, descriptors) {
    const m = typeof source === 'string' && source.match(DATA)
    return new Native(family, m ? bytes(m[1]) : source, descriptors)
  }
  window.FontFace.prototype = Native.prototype

  // шрифт, объявленный в стилях через @font-face
  const move = (style) => {
    const css = style.textContent
    if (!css.includes('@font-face') || !css.includes('data:')) return
    style.textContent = css.replace(/@font-face\s*{[^}]*}/g, (rule) => {
      const data = rule.match(DATA)
      const family = rule.match(/font-family\s*:\s*["']?([^;"'}]+)/)
      if (!data || !family) return rule
      const get = (name) => (rule.match(new RegExp(name + '\\s*:\\s*([^;}]+)')) || [])[1]
      const desc = {}
      if (get('font-weight')) desc.weight = get('font-weight').trim()
      if (get('font-style')) desc.style = get('font-style').trim()
      if (get('unicode-range')) desc.unicodeRange = get('unicode-range').trim()
      const face = new Native(family[1].trim(), bytes(data[1]), desc)
      document.fonts.add(face)
      return ''
    })
  }
  const check = (node) => {
    const el = node.nodeType === 3 ? node.parentNode : node
    if (el && el.tagName === 'STYLE') move(el)
  }
  // перехватываем стиль до того, как он попадёт на страницу
  for (const [proto, name] of [[Node.prototype, 'appendChild'], [Node.prototype, 'insertBefore'], [Element.prototype, 'append'], [Element.prototype, 'prepend']]) {
    const original = proto[name]
    proto[name] = function (...args) {
      for (const a of args) if (a && a.tagName === 'STYLE') move(a)
      return original.apply(this, args)
    }
  }
  new MutationObserver((list) => {
    for (const m of list) { check(m.target); m.addedNodes.forEach(check) }
  }).observe(document.documentElement, { childList: true, subtree: true })
})()

// Там, где площадка запрещает не гасить экран, не просим об этом: иначе в консоли нарушение политики
;(() => {
  const policy = document.permissionsPolicy || document.featurePolicy
  if (navigator.wakeLock && policy && !policy.allowsFeature('screen-wake-lock')) {
    navigator.wakeLock.request = () => Promise.reject(new DOMException('wake lock is not allowed', 'NotAllowedError'))
  }
})()

// Язык из SDK Яндекс Игр. В игре только русский, он же запасной для всех остальных.
addEventListener('DOMContentLoaded', () => {
  Golem.yandex.lang.then(() => { document.documentElement.lang = 'ru' })
})
