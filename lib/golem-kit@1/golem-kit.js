/*
 * golem-kit@1: заготовка для браузерных игр чата Golem (ai.neiroset.com).
 *
 * Обычный скрипт без зависимостей, ставит window.Golem. Работает с чистым
 * canvas, с Phaser 3 и с three.js; подключать можно до них или после.
 *
 * Игра живёт в кадре-песочнице без allow-same-origin: localStorage и куки
 * бросают SecurityError, alert/prompt молчат, захват мыши запрещён. Поэтому
 * каждый вход в набор обёрнут в try/catch: сбой набора пишет предупреждение
 * в консоль, но игру не роняет. Описание API и шпаргалка: README.md рядом.
 *
 * window.__golemProbe: журнал для серверного бота-проходчика (кадры, ошибки,
 * экраны, HUD, ввод), Golem.test: состояние игры и бот, который её проходит.
 * Договор с ботом: docs/golem-plan.md, раздел «Фаза 3.5».
 */
;(function (root) {
  'use strict'
  if (!root || root.Golem) return
  const doc = root.document
  const G = { version: '1.1.0' }
  const noop = () => {}
  const resolved = () => Promise.resolve()

  // ---------- общее ----------

  const said = {}
  let saidCount = 0
  function say(kind, where, e) {
    const key = kind + where + (e && e.message)
    if (said[key] || saidCount > 50) return
    said[key] = 1
    saidCount++
    try { console[kind]('[golem-kit] ' + where, e) } catch (_) {}
  }
  const warn = (where, e) => say('warn', where, e)
  // Ошибка в коде самой игры: в консоль один раз, в журнал бота со счётчиком; кадры идут дальше.
  const gameError = (e, where) => { say('error', 'game error:', e); logError(where || 'game', e) }

  // Обёртка входа в набор: исключение уходит в консоль, наружу идёт запасной ответ.
  function safe(where, fn, fallback) {
    return function () {
      try { return fn.apply(this, arguments) } catch (e) {
        warn(where, e)
        return typeof fallback === 'function' ? fallback.apply(this, arguments) : fallback
      }
    }
  }
  function on(target, type, fn, opts) {
    try { target.addEventListener(type, safe(type, fn), opts || false) } catch (e) { warn('on ' + type, e) }
  }

  // ---------- картинки игры без «грязного» холста ----------
  // У страницы без своего источника (кадр-песочница и с 25.11.2026 вкладка: CSP sandbox) файлы
  // игры чужие. new Image() без crossOrigin «пачкает» холст: three.js не загрузит его в текстуру
  // (SecurityError: Tainted canvases), getImageData бросит. Картинкам с адреса самой игры ставим
  // crossorigin до src: песочница отдаёт Access-Control-Allow-Origin (как ES-модулям и three.js).
  // Чужие адреса и data:/blob: не трогаем; поставленный игрой crossorigin не меняем.
  try {
    const opaque = String(root.origin) === 'null'
    const I = root.HTMLImageElement && root.HTMLImageElement.prototype
    const d = opaque && I && Object.getOwnPropertyDescriptor(I, 'src')
    if (d && d.set) {
      const here = root.location && root.location.host
      const own = (u) => {
        try {
          const url = new URL(String(u), root.location.href)
          return /^https?:$/.test(url.protocol) && url.host === here
        } catch (_) { return false }
      }
      Object.defineProperty(I, 'src', Object.assign({}, d, {
        set(v) {
          try { if (this.getAttribute('crossorigin') == null && own(v)) this.crossOrigin = 'anonymous' } catch (_) {}
          d.set.call(this, v)
        },
      }))
    }
  } catch (e) { warn('image crossorigin', e) }
  const now = () => (root.performance ? root.performance.now() : Date.now())
  const stopTimer = (id) => { try { if (id) clearTimeout(id) } catch (_) {} }
  const raf = (f) => (root.requestAnimationFrame ? root.requestAnimationFrame(f) : setTimeout(() => f(now()), 16))
  function el(tag, cls, parent) {
    const e = doc.createElement(tag)
    e.className = cls
    if (parent) parent.appendChild(e)
    return e
  }
  function ready(fn) {
    if (doc.body) fn()
    else doc.addEventListener('DOMContentLoaded', safe('ready', fn))
  }
  function grab(node, e) {
    try { node.setPointerCapture(e.pointerId) } catch (_) {}
    if (e.cancelable) e.preventDefault()
  }
  // Съёмочный режим (#grec=30): часы страницы виртуальные раньше всего остального (раздел ниже).
  const REC = recClock(root)

  // ---------- журнал для бота-проходчика (window.__golemProbe) ----------

  // Сервер открывает игру в Chromium без окна и читает этот объект. Пишем всегда, это дёшево;
  // каждая запись в try/catch: сбой журнала глотается и игру не трогает.
  const MAX_ERRORS = 50, MAX_SCREENS = 200, MAX_REPORTS = 200
  const P = {
    v: 1,
    frames: 0, // кадры общего requestAnimationFrame набора (он же ведёт Golem.loop)
    fps: 0, // среднее за последнюю секунду
    errors: [], // [{ msg, t, n, stack? }]: одинаковые ошибки складываются в n
    screens: [], // [{ kind, t, open }]: показ и закрытие start | over | win | show
    screenOpen: null,
    hud: { text: '', changes: 0, t: 0 },
    inputs: 0, // нажатия клавиш, кнопок мыши, экранных кнопок, касания, нажатия бота
    touchShown: false,
    hasAutoplay: false,
    reports: [], // [{ event, data, t }] из Golem.test.report
  }
  const stamp = () => Math.round(now()) // мс от загрузки страницы
  // Последние max записей: старые уходят.
  function capPush(list, item, max) {
    list.push(item)
    if (list.length > max) list.splice(0, list.length - max)
  }
  function errText(e) {
    let s
    try {
      s = e && typeof e === 'object' && e.message !== undefined ? (e.name ? e.name + ': ' : '') + e.message : String(e)
    } catch (_) { s = 'error without a description' }
    return s.slice(0, 300)
  }
  function stackOf(e) {
    try {
      const s = e && typeof e.stack === 'string' ? e.stack : ''
      return s.split('\n').filter((l) => /^\s*at |@/.test(l)).slice(0, 4).map((l) => l.trim()).join('\n').slice(0, 600)
    } catch (_) { return '' }
  }
  // where: update, render, resize, window, promise, test.state.
  function logError(where, e, at) {
    try {
      const msg = (where + ': ' + errText(e)).slice(0, 320)
      for (let i = 0; i < P.errors.length; i++) if (P.errors[i].msg === msg) { P.errors[i].n++; return }
      if (P.errors.length >= MAX_ERRORS) return
      const rec = { msg, t: stamp(), n: 1 }
      const stack = at || stackOf(e)
      if (stack) rec.stack = stack
      P.errors.push(rec)
    } catch (_) {}
  }
  const frameTimes = []
  function logFrame(t) {
    P.frames++
    frameTimes.push(t)
    while (frameTimes.length > 1 && frameTimes[0] < t - 1000) frameTimes.shift()
    const span = t - frameTimes[0]
    P.fps = span > 0 ? Math.round(((frameTimes.length - 1) * 10000) / span) / 10 : 0
  }
  const ENT = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" }
  const plainText = (html) => String(html).replace(/<[^>]*>/g, '').replace(/&(nbsp|amp|lt|gt|quot|#39);/g, (_, k) => ENT[k]).replace(/\s+/g, ' ').trim().slice(0, 200)
  function logHud(html) {
    try {
      P.hud.text = plainText(html)
      P.hud.changes++
      P.hud.t = stamp()
    } catch (_) {}
  }
  let run = null // идущее прохождение бота (Golem.test.autoplay)
  function logScreen(kind, open) {
    try { capPush(P.screens, { kind, t: stamp(), open }, MAX_SCREENS) } catch (_) {}
    try { P.screenOpen = current ? current.kind : null } catch (_) {}
    // Экран победы или проигрыша во время прохождения бота и есть его итог.
    try { if (open && run && (kind === 'win' || kind === 'over')) run.finish(kind === 'win' ? 'win' : 'lose') } catch (_) {}
  }

  // ---------- стили ----------

  // :where() даёт нулевую специфичность: любой CSS игры перебивает наши правила страницы.
  // touch-action pan-x pan-y: без щипка и двойного касания, но списки внутри (магазин, длинное меню)
  // листаются. Поля ввода снова выделяются (на iOS без этого в поле не напечатать). .golem-safe:
  // невидимый замер выреза и полоски «Домой» (env работает при viewport-fit=cover, его ставит page()).
  const PAGE_CSS = ':where(html,body){margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#000;overscroll-behavior:none;touch-action:pan-x pan-y;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;-webkit-text-size-adjust:100%;text-size-adjust:100%}' +
    ':where(input,textarea,select,[contenteditable]){-webkit-user-select:text;user-select:text;-webkit-touch-callout:default}' +
    ':where(canvas){touch-action:none}:where(img:not([draggable=true]),canvas){-webkit-user-drag:none}' +
    '.golem-safe{position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)}'
  const SAFE_B = 'env(safe-area-inset-bottom,0px)'
  const SAFE_LR = 'env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px)'
  const CSS = [
    '.golem-ui{box-sizing:border-box;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}',
    '.golem-ui *{box-sizing:border-box}',
    // Без backdrop-filter: под экраном игра продолжает рисовать, размытие каждый кадр тяжело для слабых телефонов.
    '.golem-screen{position:fixed;top:0;left:0;right:0;bottom:0;z-index:10000;display:flex;align-items:center;justify-content:center;padding:calc(16px + env(safe-area-inset-top,0px)) calc(16px + env(safe-area-inset-right,0px)) calc(16px + ' + SAFE_B + ') calc(16px + env(safe-area-inset-left,0px));background:rgba(6,8,18,.74);cursor:pointer;animation:golem-in .2s ease-out}',
    '.golem-card{width:100%;max-width:420px;max-height:100%;overflow:auto;padding:28px 22px 26px;border-radius:22px;background:rgba(22,24,38,.94);border:1px solid rgba(255,255,255,.12);box-shadow:0 20px 60px rgba(0,0,0,.5);color:#fff;text-align:center;animation:golem-pop .25s ease-out}',
    '.golem-title{font-size:clamp(28px,8vw,44px);font-weight:800;line-height:1.1}',
    '.golem-win .golem-title{color:#ffd23f}.golem-over .golem-title{color:#ff7a7a}',
    '.golem-sub{margin-top:10px;font-size:17px;line-height:1.4;opacity:.85}',
    '.golem-stats{display:flex;justify-content:center;gap:32px;margin-top:18px}',
    '.golem-stat b{display:block;font-size:34px;font-weight:800;font-variant-numeric:tabular-nums}',
    '.golem-stat span{font-size:13px;opacity:.7;text-transform:uppercase;letter-spacing:.06em}',
    '.golem-controls{display:grid;gap:6px;margin-top:16px;font-size:15px;line-height:1.35;opacity:.85}',
    '.golem-btn{margin-top:22px;min-width:200px;min-height:56px;padding:0 32px;border:0;border-radius:999px;background:#ffd23f;color:#1b1606;font-family:inherit;font-size:20px;font-weight:800;cursor:pointer;box-shadow:0 6px 0 #c99a00,0 10px 24px rgba(0,0,0,.35);touch-action:manipulation}',
    '.golem-btn:active{transform:translateY(3px);box-shadow:0 3px 0 #c99a00}',
    '.golem-hud{position:fixed;top:calc(10px + env(safe-area-inset-top,0px));left:50%;transform:translateX(-50%);z-index:9500;max-width:calc(100% - 24px);padding:6px 14px;border-radius:12px;background:rgba(0,0,0,.45);color:#fff;font-size:16px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none}',
    '.golem-touch{position:fixed;top:0;left:0;right:0;bottom:0;z-index:9000;pointer-events:none}',
    '.golem-zone{position:absolute;pointer-events:auto;touch-action:none}',
    '.golem-left{left:0;bottom:0;width:50%;height:75%}.golem-right{right:0;top:0;width:50%;height:100%}.golem-full{left:0;top:0;width:100%;height:100%}',
    '.golem-stick{position:absolute;left:calc(28px + env(safe-area-inset-left,0px));bottom:calc(28px + ' + SAFE_B + ');width:112px;height:112px;border-radius:50%;background:rgba(255,255,255,.1);border:2px solid rgba(255,255,255,.3);opacity:.55;transition:opacity .15s}',
    '.golem-stick.on{opacity:1}',
    '.golem-knob{position:absolute;left:50%;top:50%;width:52px;height:52px;margin:-26px 0 0 -26px;border-radius:50%;background:rgba(255,255,255,.5);box-shadow:0 2px 8px rgba(0,0,0,.3)}',
    '.golem-tbtn{position:absolute;pointer-events:auto;touch-action:none;display:flex;align-items:center;justify-content:center;border-radius:50%;background:rgba(255,255,255,.16);border:2px solid rgba(255,255,255,.42);color:#fff;font-size:28px;font-weight:700;text-shadow:0 1px 3px rgba(0,0,0,.6)}',
    '.golem-tbtn.on{background:rgba(255,255,255,.38);transform:scale(.93)}',
    // Раскладка дугой: место и размер кнопки в переменных (--gbx --gby --gbs, на низком экране --gbx2 --gby2 --gbs2),
    // поэтому свои правила игры (инлайн-стиль, !important) их перебивают, а набор свои места не переписывает.
    '.golem-tbtn.golem-arc{width:var(--gbs);height:var(--gbs);bottom:calc(var(--gby) + ' + SAFE_B + ')}',
    '.golem-tbtn.golem-arc.golem-br{right:calc(var(--gbx) + env(safe-area-inset-right,0px))}.golem-tbtn.golem-arc.golem-bl{left:calc(var(--gbx) + env(safe-area-inset-left,0px))}',
    '.golem-tbtn.golem-word{font-size:15px}',
    '.golem-touch{opacity:var(--golem-op,1)}',
    // Значок, подпись под значком, кольцо перезарядки, число на кнопке, состояния.
    '.golem-ico{display:block;width:54%;height:54%;pointer-events:none}.golem-ico svg{display:block;width:100%;height:100%;overflow:visible;filter:drop-shadow(0 1px 2px rgba(0,0,0,.55))}',
    '.golem-tbtn.golem-capped .golem-ico{width:42%;height:42%;margin-top:-12%}',
    '.golem-tcap{position:absolute;left:4px;right:4px;bottom:14%;font-size:11px;font-weight:800;line-height:1;letter-spacing:.02em;text-align:center;white-space:nowrap;overflow:hidden;pointer-events:none}',
    '.golem-tcd{position:absolute;top:-2px;left:-2px;right:-2px;bottom:-2px;border-radius:50%;pointer-events:none}',
    '.golem-tnum{position:absolute;top:-6px;right:-6px;min-width:24px;height:24px;padding:0 6px;border-radius:12px;background:rgba(0,0,0,.72);border:2px solid rgba(255,255,255,.55);font-size:13px;font-weight:800;line-height:20px;text-align:center;text-shadow:none;pointer-events:none}',
    '.golem-tbtn.golem-latched{background:rgba(110,225,255,.36);border-color:rgba(170,240,255,.95)}',
    '.golem-tbtn.golem-ready{border-color:#ffd23f;color:#fff3b0;box-shadow:0 0 0 3px rgba(255,210,63,.35),0 0 18px rgba(255,210,63,.55);animation:golem-ready 1s ease-in-out infinite alternate}',
    '.golem-tbtn.golem-wait,.golem-tbtn.golem-none{opacity:.45}',
    '@keyframes golem-ready{to{box-shadow:0 0 0 5px rgba(255,210,63,.2),0 0 26px rgba(255,210,63,.75)}}',
    '@media (max-height:499px){.golem-tbtn{font-size:24px}.golem-tbtn.golem-word{font-size:13px}.golem-tbtn.golem-arc{width:var(--gbs2);height:var(--gbs2);bottom:calc(var(--gby2) + ' + SAFE_B + ')}' +
      '.golem-tbtn.golem-arc.golem-br{right:calc(var(--gbx2) + env(safe-area-inset-right,0px))}.golem-tbtn.golem-arc.golem-bl{left:calc(var(--gbx2) + env(safe-area-inset-left,0px))}}',
    // Подсказка на iPhone один раз при первом старте («На экран „Домой“»), касание убирает.
    '.golem-toast{position:fixed;left:50%;top:calc(66px + env(safe-area-inset-top,0px));transform:translateX(-50%);z-index:9700;width:max-content;max-width:min(420px,calc(100% - 32px));padding:12px 16px;border-radius:14px;background:rgba(10,12,22,.92);border:1px solid rgba(255,255,255,.16);color:#fff;font-size:15px;line-height:1.35;text-align:center;animation:golem-in .2s ease-out}',
    // Меню Golem.flow: второстепенные кнопки, переключатели звука и музыки, кнопка паузы в углу.
    '.golem-card .golem-btn2{display:block;margin:12px auto 0;min-height:48px;font-size:17px;background:transparent;color:inherit;border:2px solid currentColor;box-shadow:none;opacity:.85}',
    '.golem-togs{display:flex;justify-content:center;gap:10px;margin-top:18px;flex-wrap:wrap}',
    '.golem-tog{min-height:44px;padding:0 16px;border-radius:999px;border:2px solid currentColor;background:transparent;color:inherit;font:inherit;font-size:15px;font-weight:700;cursor:pointer}',
    '.golem-tog.off{opacity:.45}.golem-tog:disabled{opacity:.3;cursor:default}',
    // С кнопкой паузы в углу плашка счёта не заходит под неё; на узком экране (телефон в портрете)
    // она прижата влево, так ей больше места.
    'body.golem-flow .golem-hud{max-width:calc(100% - 136px - ' + SAFE_LR + ')}',
    '@media (max-width:560px){body.golem-flow .golem-hud{left:calc(10px + env(safe-area-inset-left,0px));transform:none;max-width:calc(100% - 80px - ' + SAFE_LR + ')}}',
    // Кнопка видна маленькой, а касание ловит 54 px (::before): большая закрывала подписи игры (Дима 14.12.2026).
    '.golem-pausebtn{position:fixed;top:calc(8px + env(safe-area-inset-top,0px));right:calc(8px + env(safe-area-inset-right,0px));z-index:9600;width:38px;height:38px;padding:0;border:1px solid rgba(255,255,255,.28);border-radius:11px;background:rgba(8,10,18,.5);color:#fff;cursor:pointer;touch-action:manipulation}',
    '.golem-pausebtn::before{content:"";position:absolute;top:-8px;left:-8px;right:-8px;bottom:-8px}',
    // Значок паузы рисуется, не буквами «II»: на шрифте Windows две буквы сливались в одну палку.
    '.golem-pausebtn svg{display:block;width:16px;height:16px;margin:auto}',
    // Подсказка «поверните телефон» и «графика сбилась»: поверх всего, телефон в рамке поворачивается.
    '.golem-cover{position:fixed;top:0;left:0;right:0;bottom:0;z-index:10600;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:calc(16px + env(safe-area-inset-top,0px)) calc(16px + env(safe-area-inset-right,0px)) calc(16px + ' + SAFE_B + ') calc(16px + env(safe-area-inset-left,0px));background:rgba(6,8,18,.94);color:#fff;text-align:center;font-size:22px;font-weight:800;line-height:1.25;touch-action:none}',
    '.golem-phone{position:relative;width:40px;height:68px;border:4px solid currentColor;border-radius:10px;animation:golem-turn 2.2s ease-in-out infinite}',
    '.golem-phone::after{content:"";position:absolute;left:50%;bottom:4px;width:10px;height:3px;margin-left:-5px;border-radius:2px;background:currentColor}',
    '.golem-want-portrait .golem-phone{animation-name:golem-turn-back}',
    '@keyframes golem-turn{0%,25%{transform:rotate(0)}60%,100%{transform:rotate(-90deg)}}@keyframes golem-turn-back{0%,25%{transform:rotate(-90deg)}60%,100%{transform:rotate(0)}}',
    '.golem-fshint{margin-top:10px;font-size:14px;line-height:1.35;opacity:.8}',
    '@keyframes golem-in{from{opacity:0}}@keyframes golem-pop{from{opacity:0;transform:scale(.92)}}',
    // Экран загрузки в стиле заставки Golem на /ai-games (Дима 09.12.2026: «цвета моргают и названия
    // странные»): всегда свои цвета Golem, а не цвета меню игры; знак GOLEM, под ним название игры
    // моноширинным в две строки с многоточием, «Загрузка_» с мигающим курсором и полоса из 20 блоков в
    // неоновой рамке, блоки зажигаются целиком. Поверх строки развёртки кинескопа и виньетка.
    // Фон непрозрачный с первого кадра (не видно ни сцены, ни своей надписи игры), надпись и полоса
    // проявляются классом golem-loading-on, уход за 150 мс. Слой между экранами и заслонкой.
    // Знак шрифтом Golem Mark: Black Ops One (SIL OFL) только с буквами GOLEM golem, 1,2 КБ data:-адресом
    // (тот же, что app/utils/golemMarkFont.ts), готов к первой отрисовке без загрузки файла.
    "@font-face{font-family:'Golem Mark';font-style:normal;font-weight:400;font-display:block;src:url(data:font/woff2;base64,d09GMgABAAAAAAS4AA4AAAAACXQAAARkAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGhYbgywcKgZgAGwRCAqFUINwATYCJAMsCxgABCAFhBIHIBuHByguBpyyPXRBMyHWeLAMGLnYz6+narI4cAqer7l/z91skn3ZT8xlRYiOQHbqAFhVVVUSWkDJ8f/bb91BJUEcomiF6BbxL/oGk8bZ0ghleXg4Zm9VFq3DBg2gAW602WyUhxZp3pZ2f/j92Vsi0ioqHKm4uNAchSMSyHir12B+F8D/0DX51zqbRyo24P0tooCCKm30YEvwgUaElkWSFKhukd2psMy/DwFRAEARIiAEBIo0ULOh/Tki29kXGxEaEBJIQDbzTzZ8QIDQIgwlkEAoEEcosAGTRANXgeFUKyrGJRweXyBCAuKII6mAuALiiWV+LDPxwR+PirHMJdo52mntXNkCoEignIFiDFCuQYMHeKLIIEQ4ASES+wPhN0dgEH7TRkCuCAU8bAv5fzcKfTeM9EBxooNqgrg4gA8hKqf7Eoo7wtvXhC+Ef78BELCmBY1SFfM0jgz8CYLCmVW3b4CEOlyG38qvgScCJb/wCRfRVIdGKCxR9mLkpAmk4TozSo5w4U7TWwDHgFoVpD+wcQBTAK/N2GUNeGiOciP/+QHMfXIOCED3MzKQxwEKOCCJQ0ASbRKQII5DGaJlYESisFAEWoh9nPkL8XzjyuV9e3fuIOgthASBDcACSAFp4BLgGwBoAOBwKKIVyZn3PON7+pBaB4EXcW3EN9oEgd0araNVlN4qUU6s2uRYiVbRC/yF1kQrap4MVwclje5u22w7hcbvmYsXuqbXJm3xL1axjvWtP3q+Ny9mMBB9As+q6AXuQmumipX2JLVKYhm3XhYV3bVrOgE3A+MqEyLRxqr4HE0mRo/3EuqUAp0ITunWFm+1rjyhnrce7uEja8TZlLB1ZieftHCoVM1Qoav1Q2zLm+w85Xo/QZVBx0sjqJkvvr9moe/lHnn9wWi0sMqC+nq0+Tp7yxrZ7n6QOPsZxO1TrM5d/26FAIuMVceYAWuyDe1nmZJdb1z0meowCyzKm6RVjmIdW/u4/kC9G7N25///NP4tcuBcLM0RjZWpV2N25WlL1w7YclC+fvPM+vvbXJ9/REV2bzFVUzuhvv7oKumGdKYuNlFZH7N34Jm/cXkhXhz/t/2HJCFqWf25AUCAJLyNHz5Gg+yuHwrbAPDua74G4N3/dg3+wfJ0u7kHPAqA4P+a7WcfCtxeBCbtyOaqnXBXWp95DnbpX665Nuszd03INJqZ6TIz+ZOaK3xRZiFrDFg9fHW8GdMdAnxTYE46AtwAkiky3GAqMR4zHR1eMbWKhIDpGpfoOaWnJNFiECI8nWgUqguuQZ0GDfKMo5Jwo2hsT8Q2sx+jE6LRKCdEJ9nXevpdQSMVOTnjymYGsrFwVlGr1kJav9CrnYK5xGMpEoR0xmqauXy/ICkaYNraM+SNJJylW4gcgkY2yZREce313pOyGnXqNOk01lxNdQa5kAuMPM53HSwufUvSaWtriI2vrMs7vU+2vRcNSbrGdtFt6K9pKyBN3K2qNZtXjTnSO7U5JUGh3n0AAAA=) format('woff2')}",
    '.golem-loading{position:fixed;top:0;left:0;right:0;bottom:0;z-index:10500;display:flex;align-items:center;justify-content:center;padding:16px;background:#101410;color:#c4f0a6;transition:opacity .15s ease-out;--gkb:calc((min(320px,72vw) - 14px) / 20)}',
    '.golem-loading::before{content:"";position:absolute;top:0;left:0;right:0;bottom:0;background:radial-gradient(ellipse 70% 75% at 50% 48%,#1c241b 0%,#161c16 45%,#101410 85%,#0b0e0b 100%);pointer-events:none}',
    '.golem-loading::after{content:"";position:absolute;top:0;left:0;right:0;bottom:0;pointer-events:none;background:repeating-linear-gradient(to bottom,rgba(0,0,0,0) 0,rgba(0,0,0,.13) 1.5px,rgba(0,0,0,0) 3px),radial-gradient(ellipse 72% 68% at 50% 50%,rgba(0,0,0,0) 52%,rgba(0,0,0,.42) 100%)}',
    '.golem-loading-out{opacity:0;pointer-events:none}',
    // Ждём ровных кадров: экран чуть прозрачен (глазу не видно), иначе браузер не рисует меню под
    // непрозрачным слоем и рисует его (картинки, градиенты) только в миг ухода экрана, с заминкой.
    '.golem-loading-warm{opacity:.995}',
    '.golem-load-in{position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;gap:10px;width:min(320px,72vw);opacity:0;transition:opacity .25s ease-out;font-family:"JetBrains Mono",ui-monospace,"SFMono-Regular",Menlo,Consolas,monospace;text-align:center}',
    '.golem-loading-on .golem-load-in{opacity:1}',
    ".golem-load-mark{font:400 clamp(48px,14vw,104px)/1 'Golem Mark','Black Ops One',Impact,sans-serif;letter-spacing:.075em;padding-left:.075em;white-space:nowrap;color:transparent;background:repeating-linear-gradient(90deg,#c4f0a6 0 1.65px,#91b17b 1.65px 3px);-webkit-background-clip:text;background-clip:text;filter:drop-shadow(0 0 .012em #8fd36a) drop-shadow(0 0 .04em rgba(143,211,106,.7)) drop-shadow(0 0 14px rgba(143,211,106,.55))}",
    '.golem-load-title{max-width:100%;min-height:1.4em;font-size:12px;font-weight:500;line-height:1.4;letter-spacing:.32em;text-transform:uppercase;text-shadow:0 0 8px rgba(143,211,106,.55);display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere;margin-bottom:12px}',
    '.golem-load-run{align-self:stretch;text-align:left;font-size:14px;line-height:1.4;text-shadow:0 0 8px rgba(143,211,106,.55)}',
    '.golem-load-cur{animation:golem-blink 1s steps(1) infinite}',
    '.golem-load-bar{position:relative;width:100%;height:30px;padding:5px;border:2px solid #8fd36a;box-shadow:0 0 10px rgba(143,211,106,.5),inset 0 0 8px rgba(143,211,106,.25);overflow:hidden}',
    '.golem-load-fill{width:0;height:100%;background:repeating-linear-gradient(90deg,#8fd36a 0 calc(var(--gkb) - 3px),transparent calc(var(--gkb) - 3px) var(--gkb));filter:drop-shadow(0 0 4px rgba(143,211,106,.6))}',
    '@keyframes golem-blink{50%{opacity:0}}',
    // Своя загрузка игры (window.GOLEM_LOADING, Дима 14.12.2026): картинка на весь экран, название и полоса внизу,
    // без картинки всё в середине. Цвета из --glb, --glf, --gla. Ни знака Golem, ни кинескопа.
    '.golem-loading-own{background:var(--glb);color:var(--glf)}',
    '.golem-loading-own::before{background:radial-gradient(ellipse 75% 70% at 50% 45%,var(--gla),transparent 75%);opacity:.22}',
    '.golem-loading-own::after{background:none}',
    '.golem-loading-own.golem-loading-pic{align-items:flex-end;padding-bottom:calc(max(20px,6vh) + env(safe-area-inset-bottom,0px))}',
    '.golem-loading-own.golem-loading-pic::before{background:var(--gli) center/cover no-repeat;opacity:1}',
    '.golem-loading-own.golem-loading-pic::after{background:linear-gradient(to top,var(--glb) 0%,transparent 55%);opacity:.88}',
    '.golem-loading-own .golem-load-in{width:min(560px,84vw);font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}',
    '.golem-load-logo{max-width:100%;max-height:38vh;object-fit:contain}',
    '.golem-loading-own .golem-load-title{font-size:clamp(24px,5.5vw,46px);font-weight:800;line-height:1.12;letter-spacing:0;text-transform:none;text-shadow:0 2px 14px var(--glb);text-wrap:balance}',
    '.golem-loading-own .golem-load-run{text-align:center;text-shadow:0 1px 8px var(--glb)}.golem-loading-own .golem-load-cur{display:none}',
    '.golem-loading-own .golem-load-bar{width:min(320px,72vw);height:8px;padding:0;border:0;border-radius:4px;box-shadow:none;background:rgba(127,127,127,.35)}',
    '.golem-loading-own .golem-load-fill{border-radius:4px;background:var(--gla);filter:none;transition:width .2s ease-out}',
    '@media (prefers-reduced-motion:reduce){.golem-screen,.golem-card,.golem-phone,.golem-load-cur,.golem-tbtn.golem-ready,.golem-toast{animation:none}.golem-loading,.golem-load-in{transition:none}}',
    '@media (max-height:480px){.golem-card{padding:16px 18px}.golem-title{font-size:28px}.golem-btn{margin-top:14px}}',
    // Пауза на телефоне лёжа: столбиком не влезала в экран, поэтому кнопки слева, переключатели справа.
    '@media (max-height:480px) and (min-width:560px){.golem-pause .golem-card{display:grid;grid-template-columns:1fr 1fr;gap:10px 20px;align-items:center;max-width:640px;padding:14px 22px 18px}' +
      '.golem-pause .golem-card>*{grid-column:1/-1;margin:0}.golem-pause .golem-title{font-size:24px}' +
      '.golem-pause .golem-card>.golem-btn{grid-column:1;width:100%;min-width:0;min-height:46px;padding:0 12px;font-size:16px}' +
      '.golem-pause .golem-card>.golem-togs{grid-column:2;grid-row:2/span 3;display:grid;grid-template-columns:1fr;gap:8px}.golem-pause .golem-tog{min-height:40px;padding:0 10px;font-size:14px}}',
  ].join('')

  let cssDone = false
  function css() {
    if (cssDone) return
    cssDone = true
    const s = doc.createElement('style')
    s.textContent = CSS
    ;(doc.head || doc.documentElement).appendChild(s)
  }
  // Страница игры на всё окно: без полей и прокрутки, без зума двойным касанием.
  function page() {
    const head = doc.head || doc.documentElement
    const s = doc.createElement('style')
    s.textContent = PAGE_CSS
    head.insertBefore(s, head.firstChild)
    fixViewport()
    appMeta()
  }
  // viewport игры: свой тег игры дополняем (вырез, без масштаба), а не пропускаем. Тег, который
  // стоит в коде после набора, правится ещё раз, когда страница разобрана (запуск, ready).
  let ownMeta = null
  function fixViewport() {
    let list = []
    try { if (doc.querySelectorAll) list = Array.prototype.slice.call(doc.querySelectorAll('meta[name="viewport"]')) } catch (_) {}
    if (!list.length) { const m = doc.querySelector && doc.querySelector('meta[name="viewport"]'); if (m) list.push(m) }
    if (ownMeta && list.indexOf(ownMeta) < 0) list.push(ownMeta)
    if (!list.length) {
      ownMeta = doc.createElement('meta')
      ownMeta.name = 'viewport'
      ownMeta.content = mergeViewport('')
      ;(doc.head || doc.documentElement).appendChild(ownMeta)
      return
    }
    list.forEach((m) => { const c = mergeViewport(m.content); if (m.content !== c) m.content = c })
  }
  // Страница сама по себе (архив «Играть.html», игра по прямой ссылке): «На экран „Домой“» открывает
  // её без строки адреса, как приложение. В кадре чата и на странице игры решает страница вокруг.
  function appMeta() {
    if (framed() || !doc.querySelector) return
    const head = doc.head || doc.documentElement
    ;[['mobile-web-app-capable', 'yes'], ['apple-mobile-web-app-capable', 'yes'], ['apple-mobile-web-app-status-bar-style', 'black-translucent']].forEach((p) => {
      if (doc.querySelector('meta[name="' + p[0] + '"]')) return
      const m = doc.createElement('meta')
      m.name = p[0]
      m.content = p[1]
      head.appendChild(m)
    })
  }

  // ---------- размер окна ----------

  // safe: поля выреза, скруглений и полоски «Домой» в CSS-пикселях (на компьютере нули).
  const insets = { top: 0, right: 0, bottom: 0, left: 0 }
  // pads: места экранного управления (джойстик слева, кнопки справа) в пикселях от нижних углов,
  // с полями выреза; нули, пока кнопок не видно. То же в переменных CSS --golem-pad-* у html.
  const view = { w: 1, h: 1, dpr: 1, safe: insets, pads: { left: { w: 0, h: 0 }, right: { w: 0, h: 0 } } }
  const fits = []
  const resizeCbs = []
  function measure() {
    const de = doc.documentElement
    const next = { w: Math.max(1, root.innerWidth || de.clientWidth || 0), h: Math.max(1, root.innerHeight || de.clientHeight || 0) }
    const s = stableSize(view.w > 1 ? view : null, next, G.isTouch && typing(doc.activeElement))
    view.w = s.w
    view.h = s.h
    view.dpr = Math.min(root.devicePixelRatio || 1, 2)
    measureSafe()
  }
  let safeProbe = null
  function measureSafe() {
    try {
      if (!doc.body || !root.getComputedStyle) return
      if (!safeProbe || !safeProbe.parentNode) safeProbe = el('div', 'golem-safe', doc.body)
      const cs = root.getComputedStyle(safeProbe)
      insets.top = parseFloat(cs.paddingTop) || 0
      insets.right = parseFloat(cs.paddingRight) || 0
      insets.bottom = parseFloat(cs.paddingBottom) || 0
      insets.left = parseFloat(cs.paddingLeft) || 0
    } catch (_) {}
  }
  // Предел DPR по умолчанию: общий режим качества (Golem.quality); в съёмке всегда 2.
  function defaultDpr(three) {
    if (REC) return 2
    try { return three ? G.quality.dpr : G.quality.dpr2d } catch (_) { return 2 }
  }
  function fireResize() {
    measure()
    try { padsUpdate() } catch (e) { warn('touch pads', e) }
    fits.slice().forEach((f) => { try { f() } catch (e) { warn('fit', e) } })
    resizeCbs.slice().forEach((cb) => { try { cb(view) } catch (e) { gameError(e, 'resize') } })
  }
  let resizeQueued = false
  function queueResize() {
    if (resizeQueued) return
    resizeQueued = true
    raf(() => { resizeQueued = false; fireResize() })
  }

  G.view = view

  G.onResize = safe('onResize', function (cb) {
    resizeCbs.push(cb)
    try { cb(view) } catch (e) { gameError(e, 'resize') }
    return () => { const i = resizeCbs.indexOf(cb); if (i >= 0) resizeCbs.splice(i, 1) }
  }, () => noop)

  // fit(canvas, { ctx, width, height, pixelArt, maxDpr }) или fit(renderer three.js, { camera }).
  // Предел DPR по умолчанию от Golem.quality: холст 2D до 2 (на слабых 1.5), three до 2, 1.5 или 1.
  // Постоянный размер вписывается в безопасную область (вырез и полоска «Домой» не режут игру);
  // v.safe: поля, которые игре на всё окно стоит оставить под свой счёт на холсте.
  // Three renderers seen by G.fit, for the ?perf=1 overlay (perf.js); hidden from the public API.
  Object.defineProperty(G, '_renderers', { value: new Set() })
  G.fit = safe('fit', function (target, opts) {
    opts = opts || {}
    const three = !!(target && target.domElement && target.setSize)
    if (three) G._renderers.add(target)
    const canvas = three ? target.domElement : target
    if (canvas._golemFit) canvas._golemFit.off()
    const fixed = !three && opts.width > 0 && opts.height > 0
    const v = { w: 1, h: 1, dpr: 1, scale: 1, x: 0, y: 0, safe: { top: 0, right: 0, bottom: 0, left: 0 } }
    let k = 1 // пикселей холста на единицу координат игры
    const st = canvas.style
    st.position = 'absolute'
    st.display = 'block'
    st.touchAction = 'none'
    if (opts.pixelArt) st.imageRendering = 'pixelated'

    function update() {
      const W = view.w, H = view.h
      const dpr = (v.dpr = Math.min(root.devicePixelRatio || 1, opts.maxDpr || defaultDpr(three)))
      v.safe = fixed ? { top: 0, right: 0, bottom: 0, left: 0 } : { top: insets.top, right: insets.right, bottom: insets.bottom, left: insets.left }
      if (three) {
        v.w = W; v.h = H; v.x = v.y = 0; v.scale = 1
        st.left = st.top = '0px'
        target.setPixelRatio(dpr)
        target.setSize(W, H)
        const cam = opts.camera
        if (cam && cam.isPerspectiveCamera) { cam.aspect = W / H; cam.updateProjectionMatrix() }
        return
      }
      let cw = W, ch = H, bw, bh, box = { x: 0, y: 0, w: W, h: H }
      if (fixed) {
        // Вписываем логический размер в безопасную часть окна с полосами по краям.
        box = safeBox(W, H, insets)
        v.scale = Math.min(box.w / opts.width, box.h / opts.height)
        v.w = opts.width; v.h = opts.height
        cw = Math.round(opts.width * v.scale); ch = Math.round(opts.height * v.scale)
        // Пиксель-арт рисуем в родном размере, браузер растянет без сглаживания.
        if (opts.pixelArt) { bw = opts.width; bh = opts.height } else { bw = Math.round(cw * dpr); bh = Math.round(ch * dpr) }
      } else {
        v.scale = 1; v.w = W; v.h = H
        bw = Math.round(W * dpr); bh = Math.round(H * dpr)
      }
      v.x = Math.round(box.x + (box.w - cw) / 2); v.y = Math.round(box.y + (box.h - ch) / 2)
      k = bw / v.w
      st.left = v.x + 'px'; st.top = v.y + 'px'; st.width = cw + 'px'; st.height = ch + 'px'
      // Присвоение размера стирает холст и сбрасывает ctx, поэтому только при изменении.
      if (canvas.width !== bw) canvas.width = bw
      if (canvas.height !== bh) canvas.height = bh
      if (opts.ctx) v.apply()
    }
    // Масштаб ctx под координаты игры (0..w, 0..h). Нужен снова после своего setTransform.
    v.apply = safe('fit.apply', (ctx) => {
      ctx = ctx || opts.ctx
      if (!ctx || !ctx.setTransform) return
      ctx.setTransform(k, 0, 0, k, 0, 0)
      ctx.imageSmoothingEnabled = !opts.pixelArt
    })
    // Экранные координаты (событие или clientX, clientY) в координаты игры.
    v.toLocal = safe('fit.toLocal', (x, y) => {
      if (x && typeof x === 'object') { y = x.clientY; x = x.clientX }
      return { x: (x - v.x) / v.scale, y: (y - v.y) / v.scale }
    }, () => ({ x: 0, y: 0 }))
    v.off = () => { const i = fits.indexOf(update); if (i >= 0) fits.splice(i, 1); canvas._golemFit = null }
    canvas._golemFit = v
    fits.push(update)
    measure()
    update()
    return v
  }, () => ({ w: view.w, h: view.h, dpr: 1, scale: 1, x: 0, y: 0, apply: noop, toLocal: (x, y) => ({ x, y }), off: noop }))

  // ---------- ввод ----------

  const DEFAULT_KEYS = {
    left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'],
    up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'],
    jump: ['Space'], fire: ['KeyJ', 'KeyX', 'KeyF'],
    action: ['KeyE', 'Enter'], pause: ['Escape', 'KeyP'],
  }
  const DIRS = { left: ['x', -1], right: ['x', 1], up: ['y', -1], down: ['y', 1] }
  const keymap = {}
  Object.keys(DEFAULT_KEYS).forEach((a) => { keymap[a] = DEFAULT_KEYS[a].slice() })
  const held = new Set() // зажатые клавиши (e.code) и кнопки мыши ('Mouse0')
  const virt = {} // действие: сколько экранных кнопок его держат
  const botHeld = {} // действие: сколько нажатий бота (Golem.test.autoplay) его держат
  const pend = new Set() // действия, нажатые с прошлого кадра
  const was = {} // down() в прошлом кадре
  const fresh = {} // pressed() в этом кадре
  const stick = { on: false, x: 0, y: 0 }
  const lookPend = { dx: 0, dy: 0 }
  const look = { dx: 0, dy: 0 }
  let current = null // открытый экран (screens)
  let pad = null, padOpts = null, padOff = false, lookWanted = false // экранное управление (touch)
  let dragging = false, lockFailed = false // мышь
  let lastPointer = '' // mouse, touch или pen: чем нажали в последний раз

  function rawDown(a) {
    if (virt[a] > 0 || botHeld[a] > 0) return true
    const codes = keymap[a]
    if (codes && codes.some((c) => held.has(c))) return true
    const d = DIRS[a]
    return !!(d && stick.on && stick[d[0]] * d[1] > 0.5)
  }
  // Граница кадра: что нажато с прошлого раза, становится pressed() ровно на один кадр.
  function inputFrame() {
    const acts = new Set(Object.keys(keymap).concat(Object.keys(virt), Object.keys(botHeld), Object.keys(was), Array.from(pend)))
    acts.forEach((a) => {
      const d = rawDown(a)
      fresh[a] = (d && !was[a]) || pend.has(a)
      was[a] = d
    })
    pend.clear()
    look.dx = lookPend.dx; look.dy = lookPend.dy
    lookPend.dx = lookPend.dy = 0
  }
  function pressCode(code) {
    P.inputs++
    let bound = false
    for (const a in keymap) {
      if (keymap[a].indexOf(code) < 0) continue
      bound = true
      if (!held.has(code)) pend.add(a)
    }
    held.add(code)
    return bound
  }
  function virtDown(a) { virt[a] = (virt[a] || 0) + 1; pend.add(a); P.inputs++ }
  function virtUp(a) { virt[a] = Math.max(0, (virt[a] || 0) - 1) }
  // Нажатие бота идёт в то же состояние. quiet: держать без pressed(), как клавиша,
  // зажатая под открытым экраном и подхваченная после его закрытия.
  function botDown(a, quiet) {
    botHeld[a] = (botHeld[a] || 0) + 1
    if (!quiet) { pend.add(a); P.inputs++ }
  }
  function botUp(a) { botHeld[a] = Math.max(0, (botHeld[a] || 0) - 1) }
  // Отпустить всё: потеря фокуса, скрытая вкладка, закрытие экрана.
  // Нажатия бота не трогаем: он отпускает их сам, как человек отпускает клавишу.
  function releaseAll() {
    held.clear(); pend.clear()
    Object.keys(virt).forEach((a) => { virt[a] = 0 })
    stick.on = false; stick.x = stick.y = 0
    lookPend.dx = lookPend.dy = 0
    dragging = false
    if (pad) pad.release()
  }
  const typing = (t) => !!t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || '') || !!t.isContentEditable)
  const isUi = (t) => !!(t && t.closest && t.closest('.golem-ui'))
  const isBound = (code) => Object.keys(keymap).some((a) => keymap[a].indexOf(code) >= 0)

  // Событие, которым Golem.flow закрыл паузу: для ввода этого нажатия не было. Иначе оно
  // долетает сюда уже после закрытия карточки и на следующем кадре ставит паузу заново.
  let pauseKey = null
  on(root, 'keydown', (e) => {
    if (current || typing(e.target) || e === pauseKey) return
    const code = e.code || e.key
    if (!e.repeat) pressCode(code)
    else if (!held.has(code)) adopt(code)
  })
  // Автоповтор клавиши, зажатой ещё до закрытия экрана или до фокуса: down() да, pressed() нет.
  function adopt(code) {
    held.add(code)
    for (const a in keymap) if (keymap[a].indexOf(code) >= 0) was[a] = true
  }
  on(root, 'keyup', (e) => { held.delete(e.code || e.key) })
  on(root, 'blur', releaseAll)

  // Стрелки и пробел в кадре без прокрутки листают страницу чата снаружи, их надо отменять.
  // Но Phaser пропускает клавиши с defaultPrevented, поэтому отмена идёт отдельным слушателем,
  // который такт каждый кадр переставляет в конец очереди window: он срабатывает после Phaser.
  const blockScroll = safe('keydown', (e) => {
    if (typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return
    if (isBound(e.code || e.key) && e.preventDefault) e.preventDefault()
  })
  function keepLast() {
    root.removeEventListener('keydown', blockScroll)
    root.addEventListener('keydown', blockScroll)
  }

  // Мышь: кнопки как 'Mouse0'/'Mouse2', поворот при захвате мыши или перетаскиванием.
  on(root, 'pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || current || isUi(e.target)) return
    pressCode('Mouse' + e.button)
    dragging = true
  })
  on(root, 'pointerup', (e) => {
    if (e.pointerType !== 'mouse') return
    held.delete('Mouse' + e.button)
    if (!e.buttons) dragging = false
  })
  // Вторая кнопка при уже зажатой (огонь в прицеле: правая держит прицел, левая стреляет) по правилам браузера
  // приходит не pointerdown/pointerup, а pointermove с e.button >= 0 и новым e.buttons — сверяем зажатые по маске.
  const CHORD = [[1, 'Mouse0'], [2, 'Mouse2'], [4, 'Mouse1']]
  on(root, 'pointermove', (e) => {
    if (e.pointerType !== 'mouse') return
    if (e.button >= 0 && e.buttons) {
      for (const [bit, code] of CHORD) {
        if (!(e.buttons & bit)) held.delete(code)
        else if (!held.has(code) && !current && !isUi(e.target)) pressCode(code)
      }
    }
    if (doc.pointerLockElement || (dragging && e.buttons)) {
      lookPend.dx += e.movementX || 0
      lookPend.dy += e.movementY || 0
    }
    if (!e.buttons) { dragging = false; held.delete('Mouse0'); held.delete('Mouse1'); held.delete('Mouse2') }
  })
  on(root, 'contextmenu', (e) => { if (isBound('Mouse2')) e.preventDefault() })
  on(doc, 'pointerlockerror', () => { lockFailed = true })

  G.input = {
    look,
    // {x, y} от -1 до 1: стрелки/WASD или джойстик. y вниз положительный, как на экране.
    axis: safe('input.axis', () => {
      if (stick.on && (stick.x || stick.y)) return { x: stick.x, y: stick.y }
      let x = (rawDown('right') ? 1 : 0) - (rawDown('left') ? 1 : 0)
      let y = (rawDown('down') ? 1 : 0) - (rawDown('up') ? 1 : 0)
      const len = Math.hypot(x, y)
      if (len > 1) { x /= len; y /= len }
      return { x, y }
    }, () => ({ x: 0, y: 0 })),
    down: safe('input.down', (a) => rawDown(a), false),
    pressed: safe('input.pressed', (a) => !!fresh[a], false),
    // bind({ jump: ['Space', 'KeyW'], dash: 'ShiftLeft' }): заменяет клавиши этих действий.
    bind: safe('input.bind', (map) => {
      Object.keys(map || {}).forEach((a) => { keymap[a] = [].concat(map[a]).filter(Boolean) })
      return G.input
    }),
    clear: safe('input.clear', releaseAll),
    // По щелчку пробует захватить мышь. В песочнице без allow-pointer-lock не выйдет,
    // тогда поворот работает перетаскиванием с зажатой кнопкой. На телефоне мыши нет: касание
    // захват не просит, а Golem.touch без явного look сам даёт область поворота пальцем.
    lockPointer: safe('input.lockPointer', (target) => {
      target = target || doc.querySelector('canvas') || doc.body
      if (!lookWanted) {
        lookWanted = true
        if (pad && padOpts && padOpts.look === undefined) G.touch(padOpts)
      }
      on(target, 'click', () => {
        if (lastPointer === 'touch' || lastPointer === 'pen') return
        if (lockFailed || doc.pointerLockElement || current || !target.requestPointerLock) return
        const p = target.requestPointerLock()
        if (p && p.catch) p.catch(() => { lockFailed = true })
      })
    }),
  }

  // ---------- сенсорное управление ----------

  G.isTouch = false
  try { G.isTouch = !!(root.matchMedia && root.matchMedia('(pointer: coarse)').matches) } catch (_) {}
  function firstTouch() {
    if (!G.isTouch) G.isTouch = true
    if (flowCtl) flowCtl.touch()
    if (padOpts && !pad) ready(buildPad)
  }
  on(root, 'touchstart', firstTouch, { capture: true, passive: true })
  on(root, 'pointerdown', (e) => { if (e.pointerType === 'touch') firstTouch() }, true)

  const ENDS = ['pointerup', 'pointercancel', 'lostpointercapture']
  // ︎: текстовый вид стрелок, иначе iOS рисует их цветными эмодзи.
  const LABELS = { jump: '▲', fire: '●', action: '★', pause: 'II', up: '▲', down: '▼', left: '◀︎', right: '▶︎' }
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k)
  // Своё свойство стиля (--имя): в браузере setProperty, в поддельном DOM тестов просто поле.
  function cssVar(st, k, v) { try { if (st.setProperty) st.setProperty(k, v); else st[k] = v } catch (_) {} }

  // Значки кнопок (icon): свои SVG 24×24 без текста, белые с тенью, читаются в круге 60-64 px.
  const FILL = ' fill="currentColor" stroke="none"', DARK = ' stroke="rgba(0,0,0,.5)" stroke-width="1.3"'
  const ICONS = {
    fire: '<path' + FILL + ' d="M12 2.2c2.5 1.7 4.2 4.4 4.2 7.6V16H7.8V9.8c0-3.2 1.7-5.9 4.2-7.6z"/><rect' + FILL + ' x="7.8" y="17.6" width="8.4" height="3.9" rx="1"/>',
    aim: '<circle cx="12" cy="12" r="6.6"/><path d="M12 2.2v4.4M12 17.4v4.4M2.2 12h4.4M17.4 12h4.4"/><circle' + FILL + ' cx="12" cy="12" r="1.7"/>',
    grenade: '<circle' + FILL + ' cx="11" cy="14.6" r="6.6"/><rect' + FILL + ' x="8.4" y="5.4" width="5.2" height="3.8" rx="1"/><path d="M13.4 6.6l3.4-2.4"/><circle cx="18.8" cy="4.2" r="2.1" stroke-width="1.6"/>',
    reload: '<path d="M20 12a8 8 0 1 1-2.6-5.9L20 8.6"/><path d="M20 3.6v5h-5"/>',
    swap: '<path d="M4 8.5h14.5M15 5l3.5 3.5L15 12M20 15.5H5.5M9 12l-3.5 3.5L9 19"/>',
    jump: '<path stroke-width="2.6" d="M5.5 12.5 12 6l6.5 6.5M5.5 19 12 12.5l6.5 6.5"/>',
    dash: '<path stroke-width="2" d="M2.5 8.5h4.5M2 12h5.5M2.5 15.5h4.5"/><path stroke-width="2.4" d="M10.5 6l6 6-6 6M15.5 6l6 6-6 6"/>',
    punch: '<path' + FILL + ' d="M4.3 8.6a1.95 1.95 0 0 1 3.9 0 1.95 1.95 0 0 1 3.9 0 1.95 1.95 0 0 1 3.9 0 1.85 1.85 0 0 1 3.7.2V13a6.6 6.6 0 0 1-6.6 6.6h-1.3a7.5 7.5 0 0 1-7.5-7.5z"/><path' + DARK + ' d="M8.2 8.6v3M12.1 8.6v3M16 8.6v3M4.6 13.3c2.3.1 4.4-.2 6.3-.9"/>',
    kick: '<path' + FILL + ' d="M7.2 2.8h5.6v8.6l6.2 2.2c1.5.5 2.5 1.9 2.5 3.5v1H4.2v-3.4l3-2.4z"/><rect' + FILL + ' x="4.2" y="19.4" width="17.3" height="2.2" rx=".8"/>',
    special: '<path' + FILL + ' d="M12 2.6l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z"/>',
    block: '<path fill="currentColor" fill-opacity=".35" d="M12 2.6l7.4 2.9v5.7c0 4.5-3 8.3-7.4 10.2-4.4-1.9-7.4-5.7-7.4-10.2V5.5z"/>',
    super: '<path' + FILL + ' d="M13.6 2 4.8 13.4h6.1L9.6 22l9.6-12.4h-6.2z"/>',
    up: '<path' + FILL + ' d="M12 5.5 20 17H4z"/>',
    down: '<path' + FILL + ' d="M12 18.5 4 7h16z"/>',
    left: '<path' + FILL + ' d="M5.5 12 17 4v16z"/>',
    right: '<path' + FILL + ' d="M18.5 12 7 20V4z"/>',
    pause: '<rect' + FILL + ' x="5.5" y="4" width="4.6" height="16" rx="1.2"/><rect' + FILL + ' x="13.9" y="4" width="4.6" height="16" rx="1.2"/>',
  }
  const ICON_ALIAS = { shoot: 'fire', bullet: 'fire', scope: 'aim', zoom: 'aim', nade: 'grenade', bomb: 'grenade', next: 'swap', switch: 'swap', weapon: 'swap', skill: 'special', star: 'special', ult: 'super', storm: 'super', shield: 'block', guard: 'block', fist: 'punch', boot: 'kick', run: 'dash', sprint: 'dash' }
  // icon: имя значка или синоним, true (значок по имени действия), своя разметка '<svg ...>'.
  // Незнакомое имя: пусто, кнопка остаётся со словом.
  function iconSvg(name, action) {
    if (name === true) name = action
    if (typeof name !== 'string' || !name) return ''
    if (/^\s*<svg[\s>]/i.test(name)) return name
    const k = own(ICONS, name) ? name : own(ICON_ALIAS, name) ? ICON_ALIAS[name] : ''
    return k ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + ICONS[k] + '</svg>' : ''
  }

  // Раскладка кнопок одной стороны: первая в углу, остальные сотами вокруг неё (нижний ряд: угол и две
  // левее, над ним две со сдвигом на полкнопки, выше ещё); ряды чуть поднимаются от угла, как ходит
  // большой палец. Низкий экран (меньше 500 px): кнопки 60-64 px (первая до 72), края и промежутки меньше.
  // sizes: размеры по порядку → [{ x, y, s }]: x от своего бокового края, y от нижнего, s размер.
  // Три кнопки: треугольник у угла. От четырёх: нижний ряд из трёх первых (главные под палец), выше остальные.
  const PAD_SLOTS = [[1, 0], [0.5, 1], [2, 0], [1.5, 1], [0, 2], [1, 2], [3, 0], [2.5, 1], [2, 2], [0.5, 3], [1.5, 3]]
  const PAD_SLOTS_ROW = [[1, 0], [2, 0], [0.5, 1], [1.5, 1], [0, 2], [1, 2], [3, 0], [2.5, 1], [2, 2], [0.5, 3], [1.5, 3]]
  const PAD_ARC = { hi: { x: 20, y: 28, gap: 12 }, lo: { x: 16, y: 16, gap: 8 }, lift: 0.12, row: 0.88 }
  // Слово на кнопке (старые подписи PUNCH, SPECIAL) в круге 60 px не помещается: такие кнопки на низком
  // экране до 70 px (первая до 72); значки и короткие знаки 60-64 px.
  const lowSize = (s, first, word) => Math.round(Math.min(first ? 72 : word ? 70 : 64, Math.max(60, s * (first ? 0.88 : word ? 0.92 : 0.82))))
  function padLayout(sizes, low, scale, words) {
    const A = low ? PAD_ARC.lo : PAD_ARC.hi, k = scale > 0 ? scale : 1
    const sz = (sizes || []).map((s, i) => Math.round((low ? lowSize(s, i === 0, !!(words && words[i])) : s) * k))
    if (!sz.length) return []
    const S = sz[0], rest = sz.slice(1)
    const big = rest.length ? Math.max.apply(null, rest) : 0
    const u = big + A.gap, d = Math.max(0, (S - big) / 2)
    const cx = A.x + S / 2, cy = A.y + S / 2
    const out = [{ x: A.x, y: A.y, s: S }]
    const slots = sz.length >= 4 ? PAD_SLOTS_ROW : PAD_SLOTS
    rest.forEach((s, i) => {
      const slot = slots[i] || [i - slots.length + 4, 0]
      const X = slot[0] * u + (slot[0] > 0 ? d : 0)
      const Y = slot[1] * u * PAD_ARC.row + (slot[1] > 0 ? d : 0) + X * PAD_ARC.lift
      out.push({ x: Math.round(cx + X - s / 2), y: Math.round(cy + Y - s / 2), s })
    })
    return out
  }

  // Размер и прозрачность кнопок: Golem.touch({ scale, opacity }), выбор игрока в меню (Golem.store).
  const tune = { scale: 1, opacity: 1 }
  const TUNE = { scale: [1, 1.2, 0.85], opacity: [1, 0.7, 0.45] }
  const TUNE_KEY = { scale: '_tscale', opacity: '_topacity' }
  function tuneLoad() {
    const o = padOpts || {}
    tune.scale = Math.min(1.6, Math.max(0.6, +G.store.get(TUNE_KEY.scale, 0) || +o.scale || 1))
    tune.opacity = Math.min(1, Math.max(0.2, +G.store.get(TUNE_KEY.opacity, 0) || +o.opacity || 1))
  }
  let padState = Object.create(null) // действие → состояние из touch.set
  let flowState = null // состояние Golem.flow: кнопки видны только в play (без Golem.flow всегда)

  function buildPad() {
    if (pad || !padOpts) return
    css()
    const o = padOpts
    const layer = el('div', 'golem-ui golem-touch', doc.body)
    on(layer, 'contextmenu', (e) => e.preventDefault())
    const parts = []
    if (o.look !== undefined ? o.look : lookWanted) parts.push(lookZone(layer, o))
    if (o.joystick !== false) parts.push(joystick(layer))
    // Кнопки прямыми детьми слоя и последними в нём: на это опираются стили игр (nth-child, last-child).
    const btns = []
    ;(o.buttons || []).forEach((b) => { if (b && b.action) { const x = button(layer, b, o); btns.push(x); parts.push(x.release) } })
    pad = { layer, btns, joy: o.joystick !== false, vis: null, release: () => parts.forEach((f) => f()) }
    if (!padOff) P.touchShown = true
    tuneLoad()
    relayout()
    applyPad()
  }
  // Видно: игра не прятала (hide), и Golem.flow в игре (в меню, на паузе и на итоге нет), или always.
  function padVisible() {
    return !padOff && (!flowState || flowState === 'play' || !!(padOpts && padOpts.always))
  }
  function applyPad() {
    if (pad) {
      const vis = padVisible()
      if (pad.vis !== vis) {
        pad.vis = vis
        pad.layer.style.display = vis ? '' : 'none'
        if (!vis) pad.release()
      }
    }
    padsUpdate()
  }
  // Места кнопок в переменных: обычный экран и низкий (CSS выбирает сам), свои места at инлайн.
  function relayout() {
    if (!pad) return
    ;['left', 'right'].forEach((side) => {
      const list = pad.btns.filter((x) => x.side === side && !x.at)
      const sizes = list.map((x) => x.size)
      const words = list.map((x) => x.word)
      const hi = padLayout(sizes, false, tune.scale), lo = padLayout(sizes, true, tune.scale, words)
      list.forEach((x, i) => {
        const st = x.el.style
        cssVar(st, '--gbx', hi[i].x + 'px'); cssVar(st, '--gby', hi[i].y + 'px'); cssVar(st, '--gbs', hi[i].s + 'px')
        cssVar(st, '--gbx2', lo[i].x + 'px'); cssVar(st, '--gby2', lo[i].y + 'px'); cssVar(st, '--gbs2', lo[i].s + 'px')
        x.hi = hi[i]; x.lo = lo[i]
      })
    })
    pad.btns.forEach((x) => {
      if (!x.at) return
      const s = Math.round(x.size * tune.scale)
      x.el.style.width = x.el.style.height = s + 'px'
      x.hi = x.lo = atBox(x.at, x.side, s)
    })
    cssVar(pad.layer.style, '--golem-op', String(tune.opacity))
    padsUpdate()
  }
  // Свои места кнопки at: { right | left, bottom | top }: число в px или строка CSS; вырез прибавляется сам.
  const atLen = (v) => (typeof v === 'number' || /^-?\d+(\.\d+)?$/.test(String(v)) ? +v + 'px' : String(v))
  function placeAt(st, at, side) {
    const h = side === 'left' ? 'left' : 'right'
    st[h] = 'calc(' + atLen(at[h] != null ? at[h] : 0) + ' + env(safe-area-inset-' + h + ',0px))'
    if (at.top != null && at.bottom == null) st.top = 'calc(' + atLen(at.top) + ' + env(safe-area-inset-top,0px))'
    else st.bottom = 'calc(' + atLen(at.bottom != null ? at.bottom : 0) + ' + ' + SAFE_B + ')'
  }
  // Место кнопки at для --golem-pad-*: только у нижних углов и в числах.
  function atBox(at, side, s) {
    const x = at[side] != null ? at[side] : 0
    const y = at.bottom != null ? at.bottom : at.top == null ? 0 : null
    return typeof x === 'number' && typeof y === 'number' ? { x, y, s } : null
  }
  // Занятые места (Golem.view.pads, переменные --golem-pad-left-w/-h и --golem-pad-right-w/-h у html,
  // класс golem-touch-on): джойстик в покое и кнопки у нижних углов, с полями выреза; нули, пока не видно.
  let padsKey = 'false,0,0,0,0'
  function padsUpdate() {
    const out = view.pads, low = view.h < 500
    out.left.w = out.left.h = out.right.w = out.right.h = 0
    const vis = !!(pad && pad.vis)
    if (vis) {
      if (pad.joy) out.left.w = out.left.h = 140 // джойстик в покое: отступ 28 и круг 112
      pad.btns.forEach((x) => {
        const b = low ? x.lo : x.hi
        if (!b || x.hidden) return
        const side = out[x.side]
        side.w = Math.max(side.w, b.x + b.s)
        side.h = Math.max(side.h, b.y + b.s)
      })
      ;['left', 'right'].forEach((k) => {
        if (!out[k].w) return
        out[k].w += Math.round(insets[k])
        out[k].h += Math.round(insets.bottom)
      })
    }
    const key = [vis, out.left.w, out.left.h, out.right.w, out.right.h].join()
    if (key === padsKey || !doc) return
    padsKey = key
    const de = doc.documentElement
    cssVar(de.style, '--golem-pad-left-w', out.left.w + 'px')
    cssVar(de.style, '--golem-pad-left-h', out.left.h + 'px')
    cssVar(de.style, '--golem-pad-right-w', out.right.w + 'px')
    cssVar(de.style, '--golem-pad-right-h', out.right.h + 'px')
    if (de.classList) { if (vis) de.classList.add('golem-touch-on'); else de.classList.remove('golem-touch-on') }
  }
  // touch.set(action, { ready, cooldown, count, label, icon, hidden, on }): новое поверх прежнего.
  // on: включить или выключить кнопку-переключатель (mode: 'toggle') из игры, разово.
  function setButton(action, s) {
    if (!action || !s || typeof s !== 'object') return
    const cur = own(padState, action) ? padState[action] : (padState[action] = {})
    Object.keys(s).forEach((k) => { if (k !== 'on') cur[k] = s[k] })
    if (!pad) return
    pad.btns.forEach((x) => {
      if (x.action !== action) return
      x.paint()
      if (s.on !== undefined) x.latch(!!s.on)
    })
    if (own(s, 'hidden')) padsUpdate()
  }
  // Строки меню Golem.flow для экранного управления (только на сенсорном экране): «Автоогонь», если игра
  // его объявила (ключ autofire в Golem.store, как у своих настроек игр), размер и видимость кнопок
  // у игр от трёх кнопок (или tune: true; tune: false без них).
  function touchToggles(row) {
    const o = padOpts
    if (!o || !G.isTouch) return
    if (o.autofire) {
      const b = el('button', 'golem-tog', row)
      b.type = 'button'
      const get = () => G.store.get('autofire', true) !== false
      const draw = () => { const v = get(); b.textContent = '🎯 ' + word('autofire'); b.className = 'golem-tog' + (v ? '' : ' off'); if (b.setAttribute) b.setAttribute('aria-pressed', v ? 'true' : 'false') }
      draw()
      on(b, 'click', (e) => { e.stopPropagation(); G.store.set('autofire', !get()); draw() })
    }
    const many = (o.buttons || []).filter((b) => b && b.action).length >= 3
    if (o.tune === true || (o.tune !== false && many)) {
      ;[['scale', '⬤︎ '], ['opacity', '◐︎ ']].forEach((p) => {
        const key = p[0], list = TUNE[key]
        const b = el('button', 'golem-tog', row)
        b.type = 'button'
        const draw = () => { b.textContent = p[1] + word(key === 'scale' ? 'tscale' : 'topacity') + ' ' + Math.round(tune[key] * 100) + '%' }
        draw()
        on(b, 'click', (e) => {
          e.stopPropagation()
          tune[key] = list[(list.indexOf(tune[key]) + 1) % list.length]
          G.store.set(TUNE_KEY[key], tune[key])
          relayout()
          draw()
        })
      })
    }
  }

  // Плавающий джойстик: появляется там, где палец коснулся левой половины.
  function joystick(layer) {
    const z = el('div', 'golem-zone golem-left', layer)
    const base = el('div', 'golem-stick', z)
    const knob = el('div', 'golem-knob', base)
    const R = 56, DEAD = 0.15
    let id = null, cx = 0, cy = 0
    function rest() {
      id = null; stick.on = false; stick.x = stick.y = 0
      base.classList.remove('on')
      base.style.left = base.style.top = base.style.bottom = ''
      knob.style.transform = ''
    }
    on(z, 'pointerdown', (e) => {
      if (id !== null) return
      id = e.pointerId; cx = e.clientX; cy = e.clientY
      grab(z, e)
      const r = z.getBoundingClientRect()
      base.style.left = cx - r.left - R + 'px'
      base.style.top = cy - r.top - R + 'px'
      base.style.bottom = 'auto'
      base.classList.add('on')
      stick.on = true
      P.inputs++
    })
    on(z, 'pointermove', (e) => {
      if (e.pointerId !== id) return
      let dx = e.clientX - cx, dy = e.clientY - cy
      const len = Math.hypot(dx, dy) || 1
      if (len > R) { dx *= R / len; dy *= R / len }
      knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'
      const m = Math.min(len, R) / R
      const s = m < DEAD ? 0 : (m - DEAD) / (1 - DEAD) / m
      stick.x = (dx / R) * s; stick.y = (dy / R) * s
    })
    ENDS.forEach((t) => on(z, t, (e) => { if (e.pointerId === id) rest() }))
    return rest
  }

  // Область поворота камеры: перетаскивание пальцем копится в input.look.
  function lookZone(layer, o) {
    const z = el('div', 'golem-zone ' + (o.joystick === false ? 'golem-full' : 'golem-right'), layer)
    const k = o.lookSpeed || 2
    let id = null, lx = 0, ly = 0
    on(z, 'pointerdown', (e) => {
      if (id !== null) return
      id = e.pointerId; lx = e.clientX; ly = e.clientY
      grab(z, e)
      P.inputs++
    })
    on(z, 'pointermove', (e) => {
      if (e.pointerId !== id) return
      lookPend.dx += (e.clientX - lx) * k
      lookPend.dy += (e.clientY - ly) * k
      lx = e.clientX; ly = e.clientY
    })
    ENDS.forEach((t) => on(z, t, (e) => { if (e.pointerId === id) id = null }))
    return () => { id = null }
  }

  // Круглая кнопка действия. Место: дугой у своего угла (relayout) или своё at. mode 'hold' держит
  // действие, пока палец на кнопке; 'toggle' включает касанием и выключает вторым (прицел).
  // look: палец на кнопке ещё и крутит камеру, как область поворота (огонь с поворотом взгляда).
  function button(layer, b, o) {
    const auto = o.joystick === false && /^(left|right|up|down)$/.test(b.action)
    const at = b.at && typeof b.at === 'object' ? b.at : null
    const side = at ? (at.left != null && at.right == null ? 'left' : 'right')
      : b.side === 'left' || (b.side !== 'right' && auto) ? 'left' : 'right'
    const size = at ? Math.max(36, +b.size || 64) : Math.max(64, +b.size || 76)
    const btn = el('div', 'golem-tbtn ' + (side === 'left' ? 'golem-bl' : 'golem-br') + (at ? '' : ' golem-arc'), layer)
    const st = btn.style
    if (at) placeAt(st, at, side)
    const label = String(b.label || LABELS[b.action] || b.action)
    const toggle = b.mode === 'toggle'
    const lookK = b.look ? +(b.lookSpeed || o.lookSpeed) || 2 : 0
    // word: подпись словом (без значка): на низком экране такой кнопке нужно больше места.
    const x = { action: b.action, el: btn, side, at, size, hi: null, lo: null, hidden: false, word: !iconSvg(b.icon, b.action) && label.length > 2 }
    // Что нарисовано: перерисовка только при смене (set зовут хоть каждый кадр).
    const shown = { key: null, cd: 0, num: null, ready: null, hid: false }
    let ico = null, cap = null, cd = null, num = null
    x.paint = () => {
      const s = own(padState, b.action) ? padState[b.action] : {}
      const svg = iconSvg(s.icon !== undefined ? s.icon : b.icon !== undefined ? b.icon : b.action === 'pause' || undefined, b.action)
      const said = s.label != null && s.label !== '' ? String(s.label) : ''
      const text = svg ? '' : said || label
      const capText = svg ? said : ''
      const key = svg + '\n' + text + '\n' + capText
      if (key !== shown.key) {
        shown.key = key
        ;[ico, cap].forEach((n) => { if (n) n.remove() })
        ico = cap = null
        btn.textContent = text
        if (svg) { ico = el('span', 'golem-ico', btn); ico.innerHTML = svg }
        if (capText) { cap = el('span', 'golem-tcap', btn); cap.textContent = capText }
        ;[cd, num].forEach((n) => { if (n) btn.appendChild(n) })
        btn.classList[capText ? 'add' : 'remove']('golem-capped')
        btn.classList[text.length > 2 ? 'add' : 'remove']('golem-word') // слово вместо значка
        if (svg && btn.setAttribute) btn.setAttribute('aria-label', said || label)
      }
      // Кольцо перезарядки: тёмный сектор на оставшуюся долю.
      const c = s.cooldown > 0 ? Math.min(1, Math.round(s.cooldown * 100) / 100) : 0
      if (c !== shown.cd) {
        shown.cd = c
        if (c > 0 && !cd) cd = el('span', 'golem-tcd', btn)
        if (cd) {
          cd.style.display = c > 0 ? '' : 'none'
          if (c > 0) cd.style.background = 'conic-gradient(rgba(0,0,0,.55) ' + (c * 360).toFixed(1) + 'deg,rgba(0,0,0,0) 0)'
        }
      }
      // Число (гранаты, заряды): 0 тусклее; null убирает.
      const n = s.count == null || s.count === false ? null : String(s.count)
      if (n !== shown.num) {
        shown.num = n
        if (n !== null && !num) num = el('span', 'golem-tnum', btn)
        if (num) { num.style.display = n === null ? 'none' : ''; num.textContent = n === null ? '' : n }
        btn.classList[n === '0' ? 'add' : 'remove']('golem-none')
      }
      // ready: true подсвечено (супер набран), false тусклее, null как обычно.
      const r = s.ready === true ? 1 : s.ready === false ? 0 : null
      if (r !== shown.ready) {
        shown.ready = r
        btn.classList[r === 1 ? 'add' : 'remove']('golem-ready')
        btn.classList[r === 0 ? 'add' : 'remove']('golem-wait')
      }
      const hid = !!s.hidden
      if (hid !== shown.hid) {
        shown.hid = x.hidden = hid
        st.display = hid ? 'none' : ''
        if (hid) x.release()
      }
    }
    const ids = new Set(), last = {}
    let latched = false
    x.latch = (v) => {
      if (!toggle || v === latched) return
      latched = v
      if (v) virtDown(b.action)
      else virtUp(b.action)
      btn.classList[v ? 'add' : 'remove']('golem-latched')
    }
    on(btn, 'pointerdown', (e) => {
      grab(btn, e)
      if (lookK) last[e.pointerId] = [e.clientX, e.clientY]
      const first = !ids.size
      ids.add(e.pointerId)
      if (!first) return
      btn.classList.add('on')
      if (toggle) x.latch(!latched)
      else virtDown(b.action)
    })
    if (lookK) {
      on(btn, 'pointermove', (e) => {
        const p = last[e.pointerId]
        if (!p) return
        lookPend.dx += (e.clientX - p[0]) * lookK
        lookPend.dy += (e.clientY - p[1]) * lookK
        p[0] = e.clientX; p[1] = e.clientY
      })
    }
    ENDS.forEach((t) => on(btn, t, (e) => {
      delete last[e.pointerId]
      if (!ids.delete(e.pointerId) || ids.size) return
      btn.classList.remove('on')
      if (!toggle) virtUp(b.action)
    }))
    x.release = () => {
      Object.keys(last).forEach((k) => { delete last[k] })
      x.latch(false)
      if (!ids.size) return
      ids.clear()
      btn.classList.remove('on')
      if (!toggle) virtUp(b.action)
    }
    x.paint()
    return x
  }

  // touch({ joystick: 'left' | false, buttons: [{ action, label, icon, size, side, at, mode, look }], look,
  // lookSpeed, autofire, scale, opacity, tune, always }) → { show, hide, set, autofire }
  G.touch = safe('touch', function (opts) {
    const o = opts || {}
    if (o !== padOpts) padState = Object.create(null)
    padOpts = o
    if (pad) { pad.release(); pad.layer.remove(); pad = null }
    if (G.isTouch) ready(buildPad)
    else padsUpdate()
    return {
      show: () => { padOff = false; if (pad) P.touchShown = true; applyPad() },
      hide: () => { padOff = true; applyPad() },
      set: safe('touch.set', setButton),
      // Автоогонь включён (Golem.touch({ autofire: true }) и выбор игрока в меню); логика попадания своя.
      get autofire() { return !!(padOpts && padOpts.autofire) && G.store.get('autofire', true) !== false },
    }
  }, () => ({ show: noop, hide: noop, set: noop, autofire: false }))

  // ---------- экраны ----------

  const WORDS = {
    ru: { play: 'Играть', again: 'Играть снова', over: 'Игра окончена', win: 'Победа!', score: 'Счёт', best: 'Рекорд', go: 'Продолжить', start: 'Начать игру', paused: 'Пауза', restart: 'Начать заново', menu: 'В главное меню', sound: 'Звук', music: 'Музыка', // golem-ru-ok: словарь слов для игрока, рядом en и pt
      full: 'Во весь экран', fsHint: 'В Safari: «Поделиться», затем «На экран „Домой“». Оттуда игра открывается во весь экран.', rotate: 'Поверните телефон', rotateSkip: 'Играть так', glLost: 'Графика сбилась', glReload: 'Перезапустить', loading: 'Загрузка', // golem-ru-ok: словарь слов для игрока, рядом en и pt
      autofire: 'Автоогонь', tscale: 'Кнопки', topacity: 'Видимость', // golem-ru-ok: словарь слов для игрока, рядом en и pt
      // Главное меню (golem-title.js).
      levels: 'Уровни', chapters: 'Главы', level: 'Уровень', chapter: 'Глава', online: 'По сети', settings: 'Настройки', howto: 'Как играть', back: 'Назад', // golem-ru-ok: словарь слов для игрока, рядом en и pt
      quality: 'Графика', qlow: 'Низкая', qmid: 'Средняя', qhigh: 'Высокая', last: 'Последний', resWin: 'победа', resLose: 'поражение', press: 'Нажми старт', locked: 'Закрыто' }, // golem-ru-ok: словарь слов для игрока, рядом en и pt
    en: { play: 'Play', again: 'Play again', over: 'Game over', win: 'You win!', score: 'Score', best: 'Best', go: 'Continue', start: 'Start game', paused: 'Paused', restart: 'Restart', menu: 'Main menu', sound: 'Sound', music: 'Music',
      full: 'Full screen', fsHint: 'In Safari: Share, then Add to Home Screen. From there the game opens full screen.', rotate: 'Rotate your phone', rotateSkip: 'Play anyway', glLost: 'Graphics stopped', glReload: 'Restart', loading: 'LOADING',
      autofire: 'Auto-fire', tscale: 'Buttons', topacity: 'Opacity',
      levels: 'Levels', chapters: 'Chapters', level: 'Level', chapter: 'Chapter', online: 'Online', settings: 'Settings', howto: 'How to play', back: 'Back',
      quality: 'Graphics', qlow: 'Low', qmid: 'Medium', qhigh: 'High', last: 'Last', resWin: 'win', resLose: 'loss', press: 'Press start', locked: 'Locked' },
    pt: { play: 'Jogar', again: 'Jogar de novo', over: 'Fim de jogo', win: 'Vitória!', score: 'Pontos', best: 'Recorde', go: 'Continuar', start: 'Começar', paused: 'Pausa', restart: 'Recomeçar', menu: 'Menu principal', sound: 'Som', music: 'Música',
      full: 'Tela cheia', fsHint: 'No Safari: Compartilhar e depois Adicionar à Tela de Início. De lá o jogo abre em tela cheia.', rotate: 'Gire o celular', rotateSkip: 'Jogar assim', glLost: 'Os gráficos pararam', glReload: 'Reiniciar', loading: 'Carregando',
      autofire: 'Tiro automático', tscale: 'Botões', topacity: 'Opacidade',
      levels: 'Níveis', chapters: 'Capítulos', level: 'Nível', chapter: 'Capítulo', online: 'Online', settings: 'Ajustes', howto: 'Como jogar', back: 'Voltar',
      quality: 'Gráficos', qlow: 'Baixa', qmid: 'Média', qhigh: 'Alta', last: 'Última', resWin: 'vitória', resLose: 'derrota', press: 'Aperte start', locked: 'Bloqueado' },
    // Казахский (игры на kk, движок genre-app): те же ключи, что у ru.
    kk: { play: 'Ойнау', again: 'Қайта ойнау', over: 'Ойын аяқталды', win: 'Жеңіс!', score: 'Ұпай', best: 'Рекорд', go: 'Жалғастыру', start: 'Ойынды бастау', paused: 'Үзіліс', restart: 'Қайта бастау', menu: 'Басты мәзір', sound: 'Дыбыс', music: 'Музыка', // golem-ru-ok: словарь слов для игрока на казахском
      full: 'Толық экран', fsHint: 'Safari-де: «Бөлісу», содан кейін «Басты экранға қосу». Сол жерден ойын толық экранда ашылады.', rotate: 'Телефонды бұрыңыз', rotateSkip: 'Осылай ойнау', glLost: 'Графика тоқтап қалды', glReload: 'Қайта қосу', loading: 'Жүктелуде', // golem-ru-ok
      autofire: 'Автоатыс', tscale: 'Түймелер', topacity: 'Көрінуі', // golem-ru-ok
      levels: 'Деңгейлер', chapters: 'Тараулар', level: 'Деңгей', chapter: 'Тарау', online: 'Желі арқылы', settings: 'Баптаулар', howto: 'Қалай ойнау керек', back: 'Артқа', // golem-ru-ok
      quality: 'Графика', qlow: 'Төмен', qmid: 'Орташа', qhigh: 'Жоғары', last: 'Соңғы', resWin: 'жеңіс', resLose: 'жеңіліс', press: 'Бастау түймесін бас', locked: 'Жабық' }, // golem-ru-ok
  }
  // Подписи по <html lang> (или lang из Golem.flow): нет языка, значит русский; незнакомый, английский.
  let langOverride = ''
  function word(k) {
    const lang = String(langOverride || doc.documentElement.lang || 'ru').slice(0, 2).toLowerCase()
    return (WORDS[lang] || WORDS.en)[k]
  }

  let boot = null // экран загрузки (раздел «экран загрузки» ниже), null без него
  function screen(kind, opts, defaults) {
    // Тот же экран уже открыт (столкновение сработало несколько кадров подряд): второй не рисуем.
    if (current && current.kind === kind) return current.promise
    if (boot) boot.started()
    // Пока идут загрузки, меню не строится: первый экран start ждёт их конца, повторный тот же.
    // Потом оно строится под экраном загрузки и открывается, когда игра рисует ровно.
    const hold = kind === 'start' && boot && boot.holdsMenu()
    if (hold && boot.waiting()) return boot.waiting().promise
    const o = Object.assign({}, defaults)
    Object.keys(opts || {}).forEach((key) => { if (opts[key] !== undefined) o[key] = opts[key] })
    let resolve
    const promise = new Promise((r) => { resolve = r })
    if (hold) { boot.defer({ o, resolve, promise }); return promise }
    ready(() => {
      try { build(kind, o, resolve, promise) } catch (e) { warn('screens', e); resolve() }
    })
    return promise
  }
  function build(kind, o, resolve, promise) {
    css()
    if (current) current.close()
    const box = el('div', 'golem-ui golem-screen golem-' + kind, doc.body)
    // Главное меню (golem-title.js, o.main от Golem.flow): свой экран вместо карточки, щелчок мимо не начинает игру.
    let ui = null
    if (kind === 'start' && o.main && G.title && G.title.build) ui = G.title.build(box, o, { go: (v) => go(v) })
    const card = ui ? el('div', 'golem-card', null) : el('div', 'golem-card', box)
    const line = (cls, text) => { if (text != null && text !== '') el('div', cls, card).textContent = text }
    line('golem-title', o.title)
    line('golem-sub', o.subtitle || o.text)
    if (o.score != null || o.best != null) {
      const row = el('div', 'golem-stats', card)
      const stat = (label, v) => {
        if (v == null) return
        const s = el('div', 'golem-stat', row)
        el('b', '', s).textContent = v
        el('span', '', s).textContent = label
      }
      stat(o.scoreLabel || word('score'), o.score)
      stat(o.bestLabel || word('best'), o.best)
    }
    if (o.controls && o.controls.length) {
      const list = el('div', 'golem-controls', card)
      ;[].concat(o.controls).forEach((c) => { el('div', '', list).textContent = c })
    }
    const btn = el('button', 'golem-btn', card)
    btn.type = 'button'
    btn.textContent = o.button
    // buttons: [{ text, value }] под главной кнопкой; Promise экрана получает value (главная, Enter
    // и щелчок мимо дают undefined). Главная кнопка всегда первая .golem-btn: её жмёт бот.
    ;[].concat(o.buttons || []).forEach((b) => {
      const x = el('button', 'golem-btn golem-btn2', card)
      x.type = 'button'
      x.textContent = b.text
      on(x, 'click', (e) => { e.stopPropagation(); go(b.value) })
    })
    // Защита от случайного закрытия: игрок жмёт пробел или стучит по экрану в момент проигрыша.
    const born = now(), guard = kind === 'start' ? 200 : 600
    let done = false
    // go: закрыть, как закрывает игрок (с защитой от случайного нажатия); нужен боту.
    const me = { kind, promise, go, close: () => { if (!done) { close(); resolve() } } }
    function close() {
      done = true
      if (ui && ui.close) { try { ui.close() } catch (e) { warn('title', e) } }
      box.remove()
      root.removeEventListener('keydown', onKey, true)
      if (current === me) current = null
      logScreen(kind, false)
    }
    function go(value) {
      // Меню под экраном загрузки ещё не видно: Enter и пробел его не закрывают.
      if (done || now() - born < guard || (boot && boot.holds())) return
      close()
      releaseAll()
      G.sound.unlock()
      resolve(value)
    }
    // content(card, { button, go }): своё содержимое карточки (переключатели, магазин), после кнопок.
    if (typeof o.content === 'function') o.content(card, { button: btn, go })
    if (o.cls) box.classList.add(o.cls)
    function onKey(e) {
      try {
        // Главное меню: стрелки, Enter и пробел на выбранной кнопке, Esc; Enter без выбора жмёт «Играть».
        if (ui && ui.key && ui.key(e)) { e.preventDefault(); e.stopPropagation(); return }
        if (e.code !== 'Enter' && e.code !== 'Space' && e.key !== 'Enter' && e.key !== ' ') return
        // Клавиша, закрывшая экран, не должна долететь до игры (пробел не прыгает на старте).
        e.preventDefault()
        e.stopPropagation()
        if (!e.repeat) go()
      } catch (err) { warn('screens key', err) }
    }
    current = me
    if (!ui) on(box, 'click', () => go())
    root.addEventListener('keydown', onKey, true)
    logScreen(kind, true)
  }

  let hudEl = null, hudHtml = null
  function hud(html) {
    if (html == null || html === '' || html === false) {
      if (hudEl) hudEl.style.display = 'none'
      if (hudHtml != null) logHud('')
      hudHtml = null
      return
    }
    html = String(html)
    if (!doc.body) return
    if (!hudEl) { css(); hudEl = el('div', 'golem-ui golem-hud', doc.body) }
    hudEl.style.display = ''
    // Вызывают каждый кадр: трогаем DOM, только когда текст поменялся.
    if (html !== hudHtml) { hudEl.innerHTML = html; hudHtml = html; logHud(html) }
  }

  G.screens = {
    start: safe('screens.start', (o) => screen('start', o, { button: word('play') }), resolved),
    over: safe('screens.over', (o) => screen('over', o, { title: word('over'), button: word('again') }), resolved),
    win: safe('screens.win', (o) => screen('win', o, { title: word('win'), button: word('again') }), resolved),
    show: safe('screens.show', (o) => screen('show', o, { button: word('go') }), resolved),
    close: safe('screens.close', () => { if (current) current.close() }),
    hud: safe('screens.hud', hud),
    // Слово для игрока на языке игры из WORDS (главное меню golem-title.js берёт подписи отсюда).
    word: safe('screens.word', (k) => word(k), ''),
  }

  // ---------- хранилище ----------

  // В песочнице localStorage бросает SecurityError: тогда храним в памяти до перезагрузки.
  // Мост к странице сайта: если своего хранилища нет, а страница положила сохранённое в атрибут name
  // рамки (window.name = 'golem-store:1:' + JSON {ключ: строка JSON}), набор берёт данные оттуда сразу
  // при запуске, а каждую запись шлёт наверх письмом { type: 'golem-store', v: 1, key, value }
  // (value строка JSON или null) и обновляет window.name: так данные переживают и перезапуск в рамке.
  // Писем от страницы набор не слушает. Пределы те же, что на странице: лишнее живёт только в памяти.
  const mem = {}
  const prefix = 'golem:' + ((root.location && root.location.pathname) || '') + ':'
  // rate: писем за любую секунду. Страница принимает до 60 в секунду (app/utils/golemStoreBridge.ts),
  // набор шлёт не больше 40, остаток уходит следующими шагами.
  const SAVE = { label: 'golem-store:1:', keyMax: 64, valueMax: 16384, keys: 32, total: 65536, gap: 250, rate: 40 }
  let lsOk = false
  try { const ls = root.localStorage; ls.getItem(prefix + '_'); lsOk = true } catch (_) {}
  const bridge = lsOk ? null : storeBridge()
  // Мост: снимок из window.name, очередь писем раз в 250 мс, остаток при уходе со страницы.
  function storeBridge() {
    let name = ''
    try { name = String(root.name || '') } catch (_) {}
    if (name.slice(0, SAVE.label.length) !== SAVE.label) return null
    const vals = Object.create(null) // короткий ключ → строка JSON: всё, что знает игра
    // Что лежит у страницы. Набор повторяет её правило (golemStoreApply): записи идут по очереди,
    // запись, после которой угол не влезает в пределы, убирает этот ключ. Так набор и страница
    // всегда держат одно и то же, и после перезагрузки игра видит то, что видела.
    const sent = new Map()
    const dirty = new Set() // ключи, изменённые после прошлого шага, в порядке записи
    const stamps = [] // время отправленных писем за последнюю секунду
    const keyOk = (k) => typeof k === 'string' && k.length >= 1 && k.length <= SAVE.keyMax
    function fits(m) {
      if (m.size > SAVE.keys) return false
      let size = 0
      for (const [k, v] of m) {
        if (!keyOk(k) || typeof v !== 'string' || v.length > SAVE.valueMax) return false
        size += k.length + v.length
      }
      return size <= SAVE.total
    }
    // Одна запись по правилу страницы. Возвращает письмо (undefined: у страницы ничего не меняется).
    function apply(k, v) {
      const had = sent.has(k)
      if (v === null) {
        if (!had) return undefined
        sent.delete(k)
        return null
      }
      if (sent.get(k) === v) return undefined
      sent.set(k, v)
      if (fits(sent)) return v
      sent.delete(k)
      return had ? null : undefined
    }
    try {
      const tail = name.slice(SAVE.label.length)
      const data = tail.length <= SAVE.total * 4 ? JSON.parse(tail) : null
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        Object.keys(data).forEach((k) => {
          const v = data[k]
          if (typeof v !== 'string' || apply(k, v) !== v) return
          vals[k] = v
          mem[prefix + k] = v
        })
      }
    } catch (_) {}
    let timer = 0, last = -1e9
    // Шаг: сначала удаления (освобождают место), потом изменённые ключи по порядку, потом прочие
    // расхождения с тем, что у страницы (ключ, который раньше не влез, а теперь место есть).
    function flush() {
      stopTimer(timer)
      timer = 0
      const t = now()
      last = t
      while (stamps.length && stamps[0] <= t - 1000) stamps.shift()
      const gone = [], changed = []
      sent.forEach((_, k) => { if (!(k in vals)) gone.push(k) })
      dirty.forEach((k) => { if (k in vals) changed.push(k) })
      Object.keys(vals).forEach((k) => { if (!dirty.has(k) && sent.get(k) !== vals[k]) changed.push(k) })
      dirty.clear()
      const todo = gone.concat(changed)
      for (let i = 0; i < todo.length; i++) {
        const k = todo[i]
        if (stamps.length >= SAVE.rate) { for (; i < todo.length; i++) dirty.add(todo[i]); break }
        const v = apply(k, k in vals ? vals[k] : null)
        if (v === undefined) continue
        stamps.push(t)
        try { root.parent.postMessage({ type: 'golem-store', v: 1, key: k, value: v }, '*') } catch (e) { warn('store.post', e) }
      }
      const snap = Object.create(null)
      sent.forEach((v, k) => { snap[k] = v })
      try { root.name = SAVE.label + JSON.stringify(snap) } catch (e) { warn('store.name', e) }
      // Предел писем: остаток дойдёт, когда освободится место в секунде.
      if (dirty.size) timer = setTimeout(safe('store.flush', flush), Math.max(SAVE.gap, stamps[0] + 1000 - t))
    }
    function queue(k) {
      dirty.add(k)
      if (timer) return
      const wait = last + SAVE.gap - now()
      if (wait <= 0) flush()
      else timer = setTimeout(safe('store.flush', flush), wait)
    }
    const rest = () => { if (dirty.size) flush() }
    on(root, 'pagehide', rest)
    if (doc) on(doc, 'visibilitychange', () => { if (doc.visibilityState === 'hidden') rest() })
    return {
      // Равное прежнему значение дальше не идёт.
      set(k, raw) {
        if (!keyOk(k)) return
        if (raw === undefined) { if (!(k in vals)) return; delete vals[k] } else {
          if (vals[k] === raw) return
          vals[k] = raw // при пределе 32 ключей уступают новые: у страницы место уже занято
        }
        queue(k)
      },
    }
  }
  G.store = {
    get: safe('store.get', (key, fallback) => {
      const k = prefix + key
      let raw = null
      if (lsOk) try { raw = root.localStorage.getItem(k) } catch (_) {}
      if (raw == null && k in mem) raw = mem[k]
      if (raw == null) return fallback
      try { return JSON.parse(raw) } catch (_) { return fallback }
    }, (key, fallback) => fallback),
    set: safe('store.set', (key, value) => {
      const k = prefix + key
      if (value === undefined) {
        delete mem[k]
        if (lsOk) try { root.localStorage.removeItem(k) } catch (_) {}
        if (bridge) bridge.set(key, undefined)
        return value
      }
      const raw = JSON.stringify(value)
      mem[k] = raw
      if (lsOk) try { root.localStorage.setItem(k, raw) } catch (_) {}
      if (bridge && typeof raw === 'string') bridge.set(key, raw)
      return value
    }, (key, value) => value),
  }

  // ---------- звук ----------

  const A = { ctx: null, master: null, sfx: null, mus: null, noise: null, last: {}, muted: !!G.store.get('_mute', false) }
  const VOL = 0.8

  // Один голос: осциллятор или шум через фильтр, с огибающей громкости.
  // o: { freq, dur, type: sine|square|sawtooth|triangle|noise, vol, slide, delay, filter }
  function voice(o, dest, at) {
    const c = A.ctx
    const t = at + (o.delay || 0)
    const dur = Math.max(0.02, o.dur || 0.15)
    const vol = Math.max(0.0002, o.vol == null ? 0.2 : o.vol)
    const freq = o.freq || 440
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(o.attack || 0.01, dur / 2))
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    g.connect(dest)
    let src
    if (o.type === 'noise') {
      if (!A.noise) {
        A.noise = c.createBuffer(1, c.sampleRate, c.sampleRate)
        const d = A.noise.getChannelData(0)
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
      }
      src = c.createBufferSource()
      src.buffer = A.noise
      src.loop = true
      const f = c.createBiquadFilter()
      f.type = o.filter || 'lowpass'
      f.frequency.setValueAtTime(freq, t)
      if (o.slide) f.frequency.linearRampToValueAtTime(Math.max(40, freq + o.slide), t + dur)
      src.connect(f)
      f.connect(g)
    } else {
      src = c.createOscillator()
      src.type = o.type || 'square'
      src.frequency.setValueAtTime(freq, t)
      if (o.slide) src.frequency.linearRampToValueAtTime(Math.max(20, freq + o.slide), t + dur)
      src.connect(g)
    }
    src.start(t)
    src.stop(t + dur + 0.05)
  }

  const notes = (list, o) => list.map((f, i) => Object.assign({ freq: f, delay: i * o.step }, o, i === list.length - 1 ? o.last : null))
  const SFX = {
    jump: [{ freq: 260, slide: 380, dur: 0.16, type: 'square', vol: 0.16 }],
    coin: [{ freq: 988, dur: 0.07, vol: 0.14 }, { freq: 1319, dur: 0.24, vol: 0.14, delay: 0.07 }],
    hit: [{ freq: 220, slide: -150, dur: 0.18, type: 'sawtooth', vol: 0.2 }, { type: 'noise', freq: 1500, dur: 0.1, vol: 0.2 }],
    explode: [{ type: 'noise', freq: 1600, slide: -1450, dur: 0.6, vol: 0.5 }, { freq: 110, slide: -70, dur: 0.4, type: 'sine', vol: 0.45 }],
    powerup: notes([523, 659, 784, 1047], { step: 0.07, dur: 0.09, vol: 0.13 }),
    click: [{ freq: 1100, dur: 0.035, type: 'triangle', vol: 0.2 }],
    win: notes([523, 659, 784, 1047, 1319], { step: 0.1, dur: 0.13, type: 'triangle', vol: 0.25, last: { dur: 0.5 } }),
    lose: notes([392, 330, 262, 196], { step: 0.15, dur: 0.17, type: 'triangle', vol: 0.25, last: { dur: 0.55, slide: -40 } }),
    shoot: [{ freq: 900, slide: -700, dur: 0.12, vol: 0.11 }],
    step: [{ type: 'noise', freq: 600, dur: 0.05, vol: 0.12 }],
  }

  // Музыка: 32 шага восьмыми, 4 такта по 8. mel: MIDI-ноты (0 = пауза),
  // bass: смещение от тоники такта (null = пауза), drums: 0 нет, 1 лёгкие, 2 плотные.
  const SONGS = {
    retro: { bpm: 140, lead: 'square', bassType: 'triangle', roots: [48, 45, 41, 43], bass: [0, null, 12, null, 0, null, 12, 7], drums: 1,
      mel: [72, 0, 76, 0, 79, 0, 76, 74, 72, 0, 69, 0, 72, 0, 76, 0, 77, 0, 76, 0, 74, 0, 72, 0, 74, 0, 71, 0, 67, 0, 0, 0] },
    calm: { bpm: 84, lead: 'triangle', bassType: 'sine', roots: [45, 41, 48, 43], bass: [0, null, null, null, 7, null, null, null], drums: 0, len: 1.8, attack: 0.06,
      mel: [69, 0, 72, 0, 76, 0, 72, 0, 65, 0, 69, 0, 72, 0, 77, 0, 67, 0, 72, 0, 76, 0, 79, 0, 71, 0, 74, 0, 67, 0, 0, 0] },
    action: { bpm: 160, lead: 'square', bassType: 'sawtooth', roots: [40, 36, 43, 38], bass: [0, 0, 12, 0, 0, 0, 12, 0], drums: 2,
      mel: [76, 0, 79, 76, 83, 0, 79, 0, 72, 0, 76, 72, 79, 0, 76, 0, 74, 0, 79, 74, 83, 0, 79, 0, 74, 0, 78, 0, 81, 0, 78, 74] },
  }
  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12)
  const M = { want: null, style: null, step: 0, next: 0, timer: 0 }

  function drums(level, i, t) {
    if (!level) return
    if (i % 4 === 0) voice({ freq: 150, slide: -110, dur: 0.12, type: 'sine', vol: 0.5 }, A.mus, t)
    if (level > 1 && i % 4 === 2) voice({ type: 'noise', freq: 2500, dur: 0.1, vol: 0.22 }, A.mus, t)
    if (i % 2 === 1) voice({ type: 'noise', filter: 'highpass', freq: 6000, dur: 0.03, vol: level > 1 ? 0.12 : 0.07 }, A.mus, t)
  }
  // Планировщик с запасом в четверть секунды: ноты ставятся по часам AudioContext, без рывков.
  function schedule() {
    const c = A.ctx, s = SONGS[M.style]
    if (!c || !s || c.state !== 'running') return
    if (A.muted) { M.next = 0; return }
    const st = 60 / s.bpm / 2
    if (M.next < c.currentTime) M.next = c.currentTime + 0.05
    while (M.next < c.currentTime + 0.4) {
      const i = M.step % 32, t = M.next, n = s.mel[i], b = s.bass[i % 8]
      if (n) voice({ freq: midi(n), dur: st * (s.len || 0.9), type: s.lead, vol: 0.09, attack: s.attack }, A.mus, t)
      if (b != null) voice({ freq: midi(s.roots[i >> 3] + b), dur: st * 0.9, type: s.bassType, vol: 0.13 }, A.mus, t)
      drums(s.drums, i, t)
      M.next += st
      M.step++
    }
  }
  // У каждой песни свой узел громкости: ноты прошлой, поставленные наперёд, гаснут вместе с ним.
  function dropBus() {
    const old = A.mus
    A.mus = null
    if (!old) return
    old.gain.setTargetAtTime(0, A.ctx.currentTime, 0.03)
    setTimeout(() => { try { old.disconnect() } catch (_) {} }, 1000)
  }
  const musicStart = safe('music.start', (style) => {
    M.want = SONGS[style] ? style : 'retro'
    if (!A.ctx) return // заиграет при разблокировке звука
    dropBus()
    A.mus = A.ctx.createGain()
    A.mus.connect(A.master)
    M.style = M.want; M.step = 0; M.next = 0
    if (!M.timer) M.timer = setInterval(safe('music', schedule), 100)
    schedule()
  })
  const musicStop = safe('music.stop', () => {
    M.want = M.style = null
    if (M.timer) clearInterval(M.timer)
    M.timer = 0
    if (A.ctx) dropBus()
  })

  // Громкость на выходе: плавно к v за sec секунд (0 сразу), без щелчка; запасной путь: значение.
  const level = () => (A.muted ? 0 : VOL)
  function gainTo(v, sec) {
    const g = A.master && A.master.gain
    if (!g) return
    try {
      const t = A.ctx.currentTime
      g.cancelScheduledValues(t)
      g.setValueAtTime(g.value, t)
      if (sec > 0) g.linearRampToValueAtTime(v, t + sec)
      else g.setValueAtTime(v, t)
    } catch (_) { g.value = v }
  }
  // Сворачивание, блокировка экрана, звонок: звук гаснет за 40 мс и засыпает (suspend), назад
  // будится и за 80 мс возвращается. Щелчка нет, звуки за время сна не копятся (play молчит,
  // пока контекст не running), второй AudioContext не создаётся.
  let away = false, sleepTimer = 0, nudgeAt = -1e9
  function audioSleep() {
    away = true
    const c = A.ctx
    if (!c) return
    gainTo(0, 0.04)
    stopTimer(sleepTimer)
    sleepTimer = setTimeout(() => {
      if (!away || c.state !== 'running' || !c.suspend) return
      const p = c.suspend()
      if (p && p.catch) p.catch(noop)
    }, 90)
  }
  function audioWake() {
    away = false
    stopTimer(sleepTimer)
    const c = A.ctx
    if (!c) return
    if (c.state === 'running') return gainTo(level(), 0.08)
    gainTo(0, 0)
    const p = c.resume && c.resume()
    if (p && p.then) p.then(() => { if (!away) gainTo(level(), 0.08) }, noop)
  }
  // iOS: звонок, Siri, будильник переводят звук в interrupted (Android в suspended), и сам он
  // просыпается не всегда. Будим раз в секунду, пока страница видна; не вышло, разбудит касание.
  function audioWatch(c) {
    if (!c.addEventListener) return
    c.addEventListener('statechange', safe('sound.state', () => {
      if (c.state === 'running') { if (!away) gainTo(level(), 0.08); return }
      if (c.state === 'closed') return
      gainTo(0, 0)
      if (away || doc.visibilityState === 'hidden' || now() - nudgeAt < 1000) return
      nudgeAt = now()
      const p = c.resume && c.resume()
      if (p && p.catch) p.catch(noop)
    }))
  }

  // Создать или разбудить AudioContext. Работает только из жеста игрока.
  const unlock = safe('sound.unlock', () => {
    const AC = root.AudioContext || root.webkitAudioContext
    if (!AC || REC) return false // в съёмочном режиме звук молчит: часы AudioContext не виртуальные
    if (!A.ctx) {
      const c = new AC()
      A.ctx = c
      A.master = c.createGain()
      A.master.gain.value = A.muted ? 0 : VOL
      A.master.connect(c.destination)
      audioWatch(c)
      A.sfx = c.createGain(); A.sfx.connect(A.master)
      // iOS: короткий пустой буфер окончательно включает звук.
      const b = c.createBufferSource()
      b.buffer = c.createBuffer(1, 1, 22050)
      b.connect(c.destination)
      b.start(0)
    }
    if (A.ctx.state !== 'running' && A.ctx.resume) {
      const p = A.ctx.resume()
      if (p && p.catch) p.catch(noop)
    }
    if (M.want && !M.style) musicStart(M.want)
    return true
  }, false)
  // Жесты, которые браузер считает разрешением звука. Касание на pointerdown ещё не считается
  // (только мышь), для пальца разрешение приходит на pointerup и touchend.
  const gesture = (e) => { if (e.type !== 'pointerdown' || e.pointerType === 'mouse') unlock() }
  ;['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'].forEach((t) => on(root, t, gesture, true))

  const playable = () => A.ctx && A.ctx.state === 'running' && !A.muted

  G.sound = {
    unlock,
    play: safe('sound.play', (name) => {
      if (!playable()) return
      const list = SFX[name]
      if (!list) return warn('sound.play', new Error('no sound «' + name + '», available: ' + Object.keys(SFX).join(' ')))
      const t = A.ctx.currentTime
      if (A.last[name] !== undefined && t - A.last[name] < 0.035) return // десять монет за кадр звучат как одна
      A.last[name] = t
      list.forEach((o) => voice(o, A.sfx, t))
    }),
    tone: safe('sound.tone', (o) => { if (playable()) voice(o || {}, A.sfx, A.ctx.currentTime) }),
    music: { start: musicStart, stop: musicStop },
    // mute(true/false) или mute() переключить. Выбор помнится между запусками.
    mute: safe('sound.mute', (flag) => {
      A.muted = flag === undefined ? !A.muted : !!flag
      if (A.master && !away) gainTo(level(), 0.03)
      G.store.set('_mute', A.muted)
      return A.muted
    }, false),
    get muted() { return A.muted },
  }
  // Расширение audio.js (полсотни звуков с вариациями, музыка по настроению, двигатель, громкость)
  // берёт ядро и грузится из этой же папки сразу за набором: document.write ставит его до кода игры.
  // Сторож звука audio.js (01.12): уровень выхода, сон набора и «разбудить» (resume и громкость без щелчка).
  Object.defineProperty(G.sound, '_core', { value: { A, M, musicStop, VOL, away: () => away, wake: () => audioWake() } })
  // Самопроверка в браузере человека (selftest.js): адрес с хвостом #gtest=<id> открыла страница
  // чата, бот играет здесь же и отчитывается ей. Ставится раньше кода игры: ловит ошибки и сеть с начала.
  function besideKit(file, where) {
    try {
      const me = doc && doc.currentScript
      const src = me && /golem-kit\.js(?=[?#]|$)/.test(me.src || '') ? me.src.replace(/golem-kit\.js(?=[?#]|$)/, file) : ''
      if (src && doc.readyState === 'loading' && !me.async && !me.defer) doc.write('<script src="' + src + '"><\/script>')
      else if (src) { const s = doc.createElement('script'); s.src = src; (doc.head || doc.documentElement).appendChild(s) }
    } catch (e) { warn(where, e) }
  }
  try { if (/[#&]gtest=/.test(String((root.location && root.location.hash) || ''))) besideKit('selftest.js', 'selftest.js') } catch (e) { warn('selftest.js', e) }
  besideKit('audio.js', 'audio.js')
  // Frame-time overlay: only when the address has ?perf=1 or #gperf (perf.js).
  try { if (!REC && /[?&]perf=1(?![0-9])|[#&]gperf(?![A-Za-z0-9])/.test(String((root.location && (root.location.search + root.location.hash)) || ''))) besideKit('perf.js', 'perf.js') } catch (e) { warn('perf.js', e) }
  // Cover frame for the site page around the frame (golem-shot.js, Golem.shot): asleep until asked. Not in REC or #gtest.
  try { if (!REC && framed() && !/[#&]gtest=/.test(String((root.location && root.location.hash) || ''))) besideKit('golem-shot.js', 'golem-shot.js') } catch (e) { warn('golem-shot.js', e) }
  // Главное меню Golem.flow (golem-title.js): вид и живой фон отдельными файлами, всё до кода игры.
  ;['golem-title-look.js', 'golem-title-scene.js', 'golem-title.js'].forEach((f) => besideKit(f, f))
  // Big moments of every game (Golem.pop): smoke behind words, splashes, flash and shake.
  besideKit('pop.js', 'pop.js')
  // Съёмочный режим: наложения ввода (палец, мышь, клавиши, кнопки), запуск бота, CSS-анимации по часам.
  if (REC) besideKit('rec.js', 'rec.js')

  // ---------- игровой цикл ----------

  // Один requestAnimationFrame на весь набор: сначала граница кадра для ввода,
  // потом циклы Golem.loop. Phaser и three со своим циклом видят тот же ввод.
  const loops = []
  let lastT = 0, hidden = false
  function tick(t) {
    raf(tick)
    t = typeof t === 'number' ? t : now()
    const raw = lastT ? (t - lastT) / 1000 : 0
    const dt = lastT ? Math.min(0.05, Math.max(0, raw)) : 0
    lastT = t
    try { logFrame(t) } catch (_) {}
    if (boot) { try { boot.frame(t) } catch (e) { warn('loading', e) } }
    try { inputFrame(); keepLast() } catch (e) { warn('input', e) }
    if (flowFrame) { try { flowFrame() } catch (e) { warn('flow', e) } }
    loops.slice().forEach((step) => step(dt))
    try { deviceFrame(raw) } catch (e) { warn('device', e) }
  }

  // Время игры: стоп-кадр и замедление. Golem.loop отдаёт update и render dt * scale, look3d
  // (L.render) и juice2d (сцена Phaser) берут scale сами. Счёт по часам страницы, поэтому стоп-кадр
  // кончается вовремя при любой частоте кадров. base: своя постоянная скорость игры (1 обычная).
  const TM = { base: 1, stopUntil: 0, slowAt: -1e9, slowK: 1, slowHold: 0, slowBack: 1 }
  G.time = {
    get scale() {
      const t = now()
      if (t < TM.stopUntil) return 0
      const s = t - TM.slowAt
      let k = 1
      if (s < TM.slowHold) k = TM.slowK
      else if (s < TM.slowHold + TM.slowBack) { const f = (s - TM.slowHold) / TM.slowBack; k = TM.slowK + (1 - TM.slowK) * f * f * (3 - 2 * f) }
      return Math.max(0, TM.base * k)
    },
    get base() { return TM.base },
    set base(v) { TM.base = isFinite(v) && v >= 0 ? +v : 1 },
    get stopped() { return now() < TM.stopUntil },
    // hitstop(ms): мир замирает на ms (попадание 40-80, взрыв до 120); не дольше 250 мс.
    hitstop: safe('time.hitstop', (ms) => { TM.stopUntil = Math.max(TM.stopUntil, now() + G.clamp(+ms || 60, 0, 250)) }),
    // slowmo(k, sec, back): скорость k (0.3) на sec секунд (0.3), затем плавно к 1 за back (0.35).
    slowmo: safe('time.slowmo', (k, sec, back) => {
      TM.slowAt = now(); TM.slowK = G.clamp(k === undefined ? 0.3 : +k || 0, 0.02, 1)
      TM.slowHold = G.clamp(sec === undefined ? 0.3 : +sec || 0, 0, 3) * 1000; TM.slowBack = Math.max(1, G.clamp(back === undefined ? 0.35 : +back || 0, 0, 3) * 1000)
    }),
    reset: () => { TM.stopUntil = 0; TM.slowAt = -1e9; TM.base = 1 },
  }

  G.loop = safe('loop', function (update, render) {
    let paused = false
    const step = (raw) => {
      const dt = raw * G.time.scale
      if (!paused && !hidden && !covered && update) { try { update(dt) } catch (e) { gameError(e, 'update') } }
      if (render) { try { render(dt) } catch (e) { gameError(e, 'render') } }
    }
    const api = {
      start: () => { if (loops.indexOf(step) < 0) loops.push(step); paused = false; return api },
      stop: () => { const i = loops.indexOf(step); if (i >= 0) loops.splice(i, 1); return api },
      pause: () => { paused = true; return api },
      resume: () => { paused = false; return api },
      get paused() { return paused },
      get running() { return loops.indexOf(step) >= 0 },
    }
    return api.start()
  }, () => ({ start: noop, stop: noop, pause: noop, resume: noop }))

  // ---------- мелочи ----------

  G.rand = (min, max) => (max === undefined ? Math.random() * (min === undefined ? 1 : min) : min + Math.random() * (max - min))
  G.randInt = (min, max) => Math.floor(min + Math.random() * (max - min + 1))
  G.pick = (list) => list[Math.floor(Math.random() * list.length)]
  G.clamp = (v, min, max) => (v < min ? min : v > max ? max : v)
  G.lerp = (a, b, t) => a + (b - a) * t
  G.hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y

  // ---------- вид: стили и сеттинги для look2d.js и look3d.js ----------

  // Палитра сеттинга: sky зенит, horizon низ неба и туман, ground земля, path дорога, scenery
  // деревья или дома, accent акцент и кнопки, danger враги и шипы. Эти семь цветов повторены
  // в shared/golemStyles.ts (описание для модели), тест сверяет. rock, wood, sun, leaf (листва,
  // иначе scenery), gold (монеты, иначе золото) для предметов и света; props предметы вокруг
  // дороги, road вид дороги, air частицы в воздухе.
  const SETTINGS = {
    nature: { sky: '#5bb8f5', horizon: '#d4f1ff', ground: '#7ccd55', path: '#e9cf94', scenery: '#45a64e', accent: '#ffc93c', danger: '#ef5a5a', rock: '#a3abb8', wood: '#9a6438', sun: '#fff4dc', props: 'tree bush rock flower grass', road: 'dirt', air: 'pollen', clouds: 1 },
    medieval: { sky: '#6fb1e6', horizon: '#e6f0e8', ground: '#6fae4c', path: '#d6aa6e', scenery: '#2f7d43', accent: '#f4c34a', danger: '#c73a44', rock: '#9097a3', wood: '#7b4f2c', sun: '#fff0d0', props: 'pine rock bush grass tower', road: 'stone', air: 'pollen', clouds: 1 },
    fantasy: { sky: '#8f7cf5', horizon: '#ffd0ea', ground: '#6fd0a6', path: '#f4dcae', scenery: '#e46fd0', accent: '#ffe45c', danger: '#ff5c7a', rock: '#9d9ad6', wood: '#7a4f86', sun: '#fff0f8', props: 'tree mushroom crystal flower grass', road: 'tiles', air: 'sparkle', clouds: 1 },
    cyberpunk: { sky: '#0c0a24', horizon: '#47207a', ground: '#191b2e', path: '#24283f', scenery: '#33407a', accent: '#22e8ff', danger: '#ff2e93', rock: '#3c4060', wood: '#2a2d45', sun: '#b9a8ff', leaf: '#19c39a', gold: '#22e8ff', props: 'building lamp crate', road: 'neon', air: 'dust', night: 1, stars: 1, fog: [18, 80] },
    retro: { sky: '#2a0f57', horizon: '#ff8fb1', ground: '#1f0e3d', path: '#3b1764', scenery: '#ff8a3d', accent: '#ffe45c', danger: '#ff3b6b', rock: '#5a2e86', wood: '#3a1d55', sun: '#ffb0d0', leaf: '#2b1046', props: 'palm rock', road: 'grid', air: 'dust', night: 1, stars: 1, sunDisc: 1 },
    modern: { sky: '#4fa6ec', horizon: '#e3f3fb', ground: '#86c96a', path: '#4b505b', scenery: '#f2ede4', accent: '#2ec4b6', danger: '#ff5a5f', rock: '#b6bcc4', wood: '#8a6a4a', sun: '#fff6e6', leaf: '#4caf5a', props: 'building palm tree lamp', road: 'asphalt', clouds: 1 },
    space: { sky: '#060823', horizon: '#2b1f66', ground: '#77739a', path: '#9894b8', scenery: '#a07cff', accent: '#5ff3ff', danger: '#ff7a3d', rock: '#7d7aa3', wood: '#45425e', sun: '#e8ecff', leaf: '#7f6cff', props: 'rock crystal crater', road: 'metal', air: 'dust', night: 1, stars: 1, planet: 1, fog: [40, 140] },
    underwater: { sky: '#0d5c8c', horizon: '#3cc4d4', ground: '#f0d9a6', path: '#f7e7c2', scenery: '#ff7b8f', accent: '#ffd84a', danger: '#7a3cff', rock: '#7c8fa6', wood: '#c98f5a', sun: '#c8fff6', leaf: '#3fbf8f', props: 'coral seaweed rock shell', road: 'sand', air: 'bubbles', fog: [8, 55] },
    desert: { sky: '#62b5ec', horizon: '#f3dcc0', ground: '#dcae7e', path: '#ecd0a2', scenery: '#b5553a', accent: '#ffb627', danger: '#e23a5e', rock: '#c4683f', wood: '#8b5a34', sun: '#fff0d6', leaf: '#6f9a3a', props: 'mesa drygrass acacia cactus rock', road: 'sand', air: 'dust', clouds: 1, fog: [30, 120] },
  }
  // Worlds of single engines, not in the list people pick from (G.looks.settings): hell of the side view (13.12).
  const MORE_SETTINGS = {
    hell: { sky: '#4a0f14', horizon: '#f0602a', ground: '#9a4632', path: '#b0543a', scenery: '#4a1a1c', accent: '#ffb02e', danger: '#ff4a1c', rock: '#7a3a34', wood: '#3a1a16', sun: '#ffb070', leaf: '#2a0e12', gold: '#ffc83d', props: 'rock crystal', road: 'stone', air: 'dust', night: 1, vignette: 0.22, fog: [18, 80] },
  }
  const ROUND = '"Arial Rounded MT Bold","Trebuchet MS","Nunito",system-ui,sans-serif'
  // Как рисовать: mat материал 3D, bands ступени светотени, outline толщина обводки 3D
  // (0 без неё), rim блик по краю, geo форма (smooth гладкая, facet грани, box кубики),
  // ui вид экранов, pixel сколько CSS-пикселей в художественном пикселе (у pixel контур
  // 3D рисует постобработка, поэтому outline 0), night ночная палитра (неон); vivid насыщенность,
  // sunK и hemiK сила солнца и неба, hills гранёный рельеф и задник у горизонта (low-poly).
  const STYLES = {
    toon: { mat: 'toon', bands: 3, outline: 0.045, rim: 0.4, geo: 'smooth', ui: 'round', font: ROUND, weight: 900 },
    lowpoly: { mat: 'flat', bands: 0, outline: 0, rim: 0.15, geo: 'facet', ui: 'round', font: '"Trebuchet MS",system-ui,sans-serif', weight: 800, vivid: 0.25, sunK: 1.15, hemiK: 0.9, hills: 1 },
    voxel: { mat: 'flat', bands: 0, outline: 0, rim: 0.1, geo: 'box', ui: 'block', font: '"Arial Black","Segoe UI Black",Impact,system-ui,sans-serif', weight: 900 },
    minimal: { mat: 'soft', bands: 0, outline: 0, rim: 0, geo: 'smooth', ui: 'clean', font: 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif', weight: 600, pastel: 0.22 },
    pixel: { mat: 'toon', bands: 2, outline: 0, rim: 0, geo: 'facet', ui: 'block', font: '"Courier New",ui-monospace,Menlo,monospace', weight: 700, pixel: 2 },
    // Ретро (shared/golemRetro.ts): retro ключ правил. 2D рисует look2d по сетке, как pixel, а экран, палитру и
    // цвета спрайтов держит look-retro.js; 32 бита в 3D: проход приставки look3d-retro.js (ps1). Старый pixel остался
    // для опубликованных игр.
    '8bit': { mat: 'toon', bands: 2, outline: 0, rim: 0, geo: 'box', ui: 'block', font: '"Courier New",ui-monospace,Menlo,monospace', weight: 700, pixel: 3, retro: '8bit' },
    '16bit': { mat: 'toon', bands: 2, outline: 0, rim: 0, geo: 'facet', ui: 'block', font: '"Courier New",ui-monospace,Menlo,monospace', weight: 700, pixel: 2, retro: '16bit' },
    '32bit': { mat: 'flat', bands: 0, outline: 0, rim: 0, geo: 'facet', ui: 'block', font: '"Arial Black","Segoe UI Black",Impact,system-ui,sans-serif', weight: 900, retro: '32bit', ps1: 1 },
    // Пластилин (look3d-clay.js, по мотивам Claybound): матовые комковатые фигуры с отпечатками пальцев, тёплые тени.
    clay: { mat: 'clay', bands: 0, outline: 0, rim: 0.12, geo: 'smooth', ui: 'round', font: ROUND, weight: 900, pastel: 0.08, clay: 1 },
    anime: { mat: 'toon', bands: 2, outline: 0.025, rim: 0.3, geo: 'smooth', ui: 'round', font: '"Trebuchet MS","Segoe UI",system-ui,sans-serif', weight: 800 },
    neon: { mat: 'neon', bands: 0, outline: 0.04, rim: 0.6, geo: 'smooth', ui: 'glow', font: '"Trebuchet MS","Segoe UI",system-ui,sans-serif', weight: 700, night: 1, setting: 'cyberpunk' },
    // Реализм (look3d-real.js, по мотивам Lumina Zombies): PBR, туман и луна ночью, лампы, зерно; палитра приглушена.
    real: { mat: 'pbr', bands: 0, outline: 0, rim: 0, geo: 'smooth', ui: 'grim', font: '"Oswald","Arial Narrow","Segoe UI",system-ui,sans-serif', weight: 700, vivid: -0.3, real: 1, setting: 'modern' },
  }
  const COLOR_KEYS = ['sky', 'horizon', 'ground', 'path', 'scenery', 'accent', 'danger', 'rock', 'wood', 'sun', 'leaf', 'gold']

  // Цвет строкой для холста: агенты пишут и как в Phaser, числом 0xffdd55 или строкой '0xffdd55'
  // (разбор 07.12.2026: 15 игр падали на L.tex и L.fx.burst). Остальное — как есть.
  function colorCss(c) {
    if (typeof c === 'number' && isFinite(c)) return '#' + (Math.max(0, Math.round(c)) & 0xffffff).toString(16).padStart(6, '0')
    if (typeof c === 'string' && /^0x[0-9a-f]{3,8}$/i.test(c)) return '#' + c.slice(2)
    return c
  }
  function rgbOf(hex) {
    const n = parseInt(String(colorCss(hex)).replace('#', '').slice(0, 6), 16) || 0
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  }
  function hexOf(rgb) {
    return '#' + rgb.map((v) => Math.round(G.clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('')
  }
  // mix('#ff0000', '#0000ff', 0.5): цвет между двумя; shade(hex, -0.3) темнее, shade(hex, 0.3) светлее.
  const mix = (a, b, t) => { const x = rgbOf(a), y = rgbOf(b); return hexOf(x.map((v, i) => v + (y[i] - v) * t)) }
  const shade = (hex, k) => mix(hex, k < 0 ? '#000000' : '#ffffff', Math.abs(k))
  const rgba = (hex, a) => 'rgba(' + rgbOf(hex).join(',') + ',' + a + ')'

  // Неон на дневном сеттинге: та же местность ночью, акценты светятся.
  function nightOf(p) {
    p.sky = mix(p.sky, '#05030f', 0.86); p.horizon = mix(p.horizon, '#2a0f4f', 0.72)
    p.ground = mix(p.ground, '#07060f', 0.8); p.path = mix(p.path, '#0b0a18', 0.78)
    p.scenery = mix(p.scenery, '#0b0a18', 0.55); p.rock = mix(p.rock, '#0b0a18', 0.6)
    p.wood = mix(p.wood, '#0b0a18', 0.6); p.leaf = mix(p.leaf, '#0b0a18', 0.55); p.sun = '#b9a8ff'
  }

  // Готовый вид: палитра сеттинга с поправкой стиля плюс параметры стиля.
  function lookOf(style, setting) {
    const sk = STYLES[style] ? style : 'toon'
    const st = STYLES[sk]
    const gk = SETTINGS[setting] || MORE_SETTINGS[setting] ? setting : st.setting || 'nature'
    const s = SETTINGS[gk] || MORE_SETTINGS[gk]
    const p = {}
    COLOR_KEYS.forEach((k) => { p[k] = s[k] })
    p.leaf = s.leaf || s.scenery
    p.gold = s.gold || '#ffc83d'
    const night = !!(s.night || st.night)
    if (st.night && !s.night) nightOf(p)
    if (st.pastel) COLOR_KEYS.forEach((k) => { if (k !== 'sky' || !night) p[k] = mix(p[k], '#ffffff', st.pastel) })
    // Насыщенность (low-poly): цвет дальше от серого той же яркости; горизонт и солнце не трогаем.
    if (st.vivid) COLOR_KEYS.forEach((k) => { if (k !== 'horizon' && k !== 'sun') { const c = rgbOf(p[k]), l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; p[k] = hexOf(c.map((v) => l + (v - l) * (1 + st.vivid))) } })
    p.ink = night ? mix(p.sky, '#000000', 0.5) : mix(p.scenery, '#150d24', 0.82)
    p.glow = p.accent
    const out = { style: sk, setting: gk, night, palette: p }
    Object.keys(st).forEach((k) => { if (k !== 'setting' && k !== 'night') out[k] = st[k] })
    Object.keys(s).forEach((k) => { if (COLOR_KEYS.indexOf(k) < 0 && k !== 'night') out[k] = s[k] })
    out.props = String(s.props || '').split(' ').filter(Boolean)
    out.fog = s.fog || [26, 100]
    return out
  }

  // Экраны, HUD, всплывающие числа и виньетка под стиль. Свой style с id: повторный вызов меняет тему.
  function themeCss(lk) {
    const p = lk.palette, ink = p.ink, f = 'font-family:' + lk.font + ';font-weight:' + lk.weight
    const stroke = (c, w) => [[w, 0], [-w, 0], [0, w], [0, -w], [w, w], [-w, w], [w, -w], [-w, -w]].map(([x, y]) => x + 'px ' + y + 'px 0 ' + c).join(',')
    const base = 'html{background:' + p.sky + ' linear-gradient(180deg,' + p.sky + ',' + p.horizon + ') fixed}body{background:transparent}' +
      '.golem-pop{position:fixed;left:0;top:0;z-index:9400;pointer-events:none;white-space:nowrap;' + f + ';font-size:26px;will-change:transform,opacity}' +
      '.golem-vignette{position:fixed;left:0;top:0;right:0;bottom:0;z-index:1;pointer-events:none;background:radial-gradient(ellipse at 50% 45%,rgba(0,0,0,0) 58%,' + rgba(lk.night ? '#000000' : ink, lk.vignette != null ? lk.vignette : lk.night ? 0.5 : 0.28) + ' 100%)}' +
      'body .golem-ui{' + f + '}body .golem-win .golem-title{color:' + p.accent + '}body .golem-over .golem-title{color:' + p.danger + '}'
    const ui = {
      round: 'body .golem-screen{background:' + rgba(ink, 0.55) + '}' +
        'body .golem-card{background:linear-gradient(#fffdf6,' + mix(p.accent, '#ffffff', 0.82) + ');color:' + ink + ';border:4px solid ' + ink + ';border-radius:28px;box-shadow:0 8px 0 ' + ink + ',0 22px 50px rgba(0,0,0,.35)}' +
        'body .golem-title{color:' + p.accent + ';text-shadow:' + stroke(ink, 3) + ',0 6px 0 ' + ink + '}' +
        'body .golem-btn{background:' + p.accent + ';color:' + ink + ';border:4px solid ' + ink + ';box-shadow:0 6px 0 ' + ink + ';font-weight:900}' +
        'body .golem-btn:active{box-shadow:0 2px 0 ' + ink + '}' +
        'body .golem-hud{background:rgba(255,255,255,.88);color:' + ink + ';border:3px solid ' + ink + ';border-radius:16px;font-size:18px;box-shadow:0 4px 0 ' + rgba(ink, 0.6) + '}' +
        '.golem-pop{text-shadow:' + stroke(ink, 3) + ',0 4px 0 ' + ink + '}',
      block: 'body .golem-screen{background:' + rgba(ink, 0.6) + '}' +
        'body .golem-card{background:' + mix(ink, p.sky, 0.25) + ';color:#fff;border:4px solid #fff;border-radius:0;box-shadow:0 0 0 4px ' + ink + ',10px 10px 0 4px rgba(0,0,0,.45);text-transform:uppercase}' +
        'body .golem-title{color:' + p.accent + ';text-shadow:4px 4px 0 ' + ink + ';letter-spacing:.04em}' +
        'body .golem-btn{background:' + p.accent + ';color:' + ink + ';border:4px solid ' + ink + ';border-radius:0;box-shadow:6px 6px 0 ' + ink + ';text-transform:uppercase}' +
        'body .golem-btn:active{box-shadow:2px 2px 0 ' + ink + '}' +
        'body .golem-hud{background:' + rgba(ink, 0.85) + ';color:#fff;border:3px solid #fff;border-radius:0;text-transform:uppercase;font-size:17px}' +
        '.golem-pop{text-shadow:' + stroke(ink, 3) + ',4px 4px 0 ' + ink + '}',
      clean: 'body .golem-screen{background:' + rgba(mix(p.sky, '#20242c', 0.7), 0.45) + '}' +
        'body .golem-card{background:rgba(255,255,255,.96);color:#23262e;border:0;border-radius:20px;box-shadow:0 24px 60px rgba(20,24,40,.28)}' +
        'body .golem-title{color:#23262e;font-weight:700;letter-spacing:-.01em}' +
        'body .golem-btn{background:' + shade(p.accent, -0.08) + ';color:#fff;border-radius:14px;box-shadow:none;font-weight:700}' +
        'body .golem-btn:active{transform:scale(.97);box-shadow:none}' +
        'body .golem-hud{background:rgba(255,255,255,.82);color:#23262e;border-radius:12px;box-shadow:0 4px 16px rgba(0,0,0,.12)}' +
        '.golem-pop{font-size:22px;text-shadow:0 2px 6px rgba(0,0,0,.35)}',
      glow: 'body .golem-screen{background:rgba(3,2,12,.62)}' +
        'body .golem-card{background:rgba(8,6,24,.9);color:#f2ecff;border:2px solid ' + p.accent + ';border-radius:18px;box-shadow:0 0 28px ' + rgba(p.accent, 0.55) + ',inset 0 0 22px ' + rgba(p.accent, 0.25) + ';text-transform:uppercase;letter-spacing:.06em}' +
        'body .golem-title{color:#fff;text-shadow:0 0 8px ' + p.accent + ',0 0 22px ' + p.accent + ',0 0 44px ' + p.danger + '}' +
        'body .golem-win .golem-title,body .golem-over .golem-title{color:#fff}' +
        'body .golem-btn{background:rgba(0,0,0,.2);color:' + p.accent + ';border:2px solid ' + p.accent + ';box-shadow:0 0 18px ' + rgba(p.accent, 0.6) + ',inset 0 0 12px ' + rgba(p.accent, 0.35) + ';text-shadow:0 0 8px ' + p.accent + ';text-transform:uppercase;letter-spacing:.1em}' +
        'body .golem-hud{background:rgba(6,4,18,.7);color:#fff;border:1px solid ' + p.accent + ';box-shadow:0 0 14px ' + rgba(p.accent, 0.5) + ';text-shadow:0 0 6px ' + p.accent + '}' +
        '.golem-pop{color:#fff;text-shadow:0 0 6px currentColor,0 0 16px currentColor,0 0 2px #000}',
      // Реализм: тёмное стекло, тонкая светлая рамка, узкий шрифт прописными, без свечения и мультяшных теней.
      grim: 'body .golem-screen{background:radial-gradient(ellipse at 50% 40%,rgba(10,16,20,.55),rgba(0,0,0,.85))}' +
        'body .golem-card{background:rgba(10,14,17,.86);color:#d8d4c8;border:1px solid rgba(214,204,168,.35);border-radius:4px;box-shadow:0 20px 60px rgba(0,0,0,.6);text-transform:uppercase;letter-spacing:.08em}' +
        'body .golem-title{color:#e8e0c8;letter-spacing:.12em;text-shadow:0 2px 12px rgba(0,0,0,.8)}' +
        'body .golem-win .golem-title{color:#d6cca8}body .golem-over .golem-title{color:#c8402e}' +
        'body .golem-btn{background:rgba(214,204,168,.12);color:#e8e0c8;border:1px solid rgba(214,204,168,.55);border-radius:3px;box-shadow:none;text-transform:uppercase;letter-spacing:.14em}' +
        'body .golem-btn:active{background:rgba(214,204,168,.25)}' +
        'body .golem-hud{background:rgba(8,12,14,.62);color:#e8e0c8;border:1px solid rgba(214,204,168,.25);border-radius:3px;text-shadow:0 1px 3px #000;letter-spacing:.06em}' +
        '.golem-pop{color:#f2ead8;text-shadow:0 1px 3px #000,0 0 10px rgba(0,0,0,.6)}',
    }
    return base + (ui[lk.ui] || ui.round)
  }
  function theme(lk, opts) {
    // Вид, который поставила игра (look3d, look2d): по нему mech.js берёт оружие эпохи сеттинга.
    if (lk && lk.palette && G.looks) G.looks.last = lk
    if (!doc || !lk || !lk.palette) return
    css()
    let s = doc.getElementById && doc.getElementById('golem-theme')
    if (!s) { s = doc.createElement('style'); s.id = 'golem-theme'; (doc.head || doc.documentElement).appendChild(s) }
    s.textContent = themeCss(lk)
    if (boot) boot.colors() // экран загрузки берёт цвета меню новой темы
    if (opts && opts.vignette === false) return
    ready(() => { if (!doc.querySelector('.golem-vignette')) el('div', 'golem-vignette', doc.body) })
  }

  // Пиксель-арт: ступени материала как у художников, тень уходит в холодный тёмный,
  // свет в тёплый светлый. ramp('#7ccd55', 4) от тёмного к светлому.
  const COOL = '#1c1838', WARM = '#fff3cf'
  const STEPS = { 2: [-0.4, 0], 3: [-0.45, 0, 0.32], 4: [-0.6, -0.3, 0, 0.3], 5: [-0.66, -0.36, 0, 0.26, 0.52] }
  const ramp = (hex, n) => (STEPS[n] || STEPS[4]).map((t) => (t < 0 ? mix(hex, COOL, -t) : mix(hex, WARM, t)))
  // Палитра пиксель-арта сеттинга: не больше 32 цветов (небо ступенями, земля, листва,
  // дорога, камень, дерево, акцент, опасность, золото, кожа героев, чернила, белый).
  // Близкие цвета сливаются, при избытке уходит цвет из самой тесной пары.
  function pixelPalette(lk) {
    const p = lk.palette, out = []
    const far = (a, b) => { const x = rgbOf(a), y = rgbOf(b); return Math.sqrt(2 * (x[0] - y[0]) ** 2 + 4 * (x[1] - y[1]) ** 2 + 3 * (x[2] - y[2]) ** 2) / 3 }
    const add = (c) => { if (out.every((o) => far(o, c) > 9)) out.push(c) }
    ;[p.sky, mix(p.sky, p.horizon, 0.34), mix(p.sky, p.horizon, 0.67), p.horizon].forEach(add)
    for (const [c, n] of [[p.ground, 4], [p.leaf, 4], [p.scenery, 3], [p.path, 3], [p.rock, 3], [p.wood, 3], [p.accent, 3], [p.danger, 3], [p.gold, 3], ['#f0a55a', 3]]) ramp(c, n).forEach(add)
    add(p.ink); add('#ffffff'); add(mix(p.sun, '#ffffff', 0.4))
    while (out.length > 32) {
      let bi = -1, bd = Infinity
      for (let i = 4; i < out.length; i++) for (let j = 0; j < i; j++) { const d = far(out[i], out[j]); if (d < bd) { bd = d; bi = i } }
      out.splice(bi, 1)
    }
    return out
  }

  G.looks = {
    styles: STYLES,
    settings: SETTINGS,
    // get('neon', 'nature') -> { style, setting, night, palette, mat, outline, ui, font, props, fog, ... }
    get: safe('looks.get', lookOf, () => lookOf('toon', 'nature')),
    theme: safe('looks.theme', theme),
    // pixelPalette(look) -> ['#hex', ...] до 32 цветов; ramp(hex, n) ступени тени и света.
    pixelPalette: safe('looks.pixelPalette', pixelPalette, () => ['#000000', '#ffffff']),
    ramp, mix, shade, rgba,
    // css(0xffdd55) -> '#ffdd55': цвет числом, как в Phaser, для холста и L.tex.
    css: colorCss,
    // last: вид игры (его ставит theme из look3d и look2d), null до них.
    last: null,
  }

  // ---------- числа урона: общая логика L.juice.damage для 2D и 3D (juice2d, look3d-juice) ----------

  // Рецепт «приятно видеть» (ролик Capy of Gods): число рождается крупнее и за миг сжимается,
  // летит дугой вверх и вбок (стороны по очереди), сплошное и тает только в конце; цвет по смыслу;
  // размер по урону против среднего последних ударов того же вида; у крита слово, толчок крупнее
  // и наклон. Удар того же вида по цели, пока её число в воздухе, прибавляется к нему с новым
  // толчком. Чисел не больше max (50, на слабом телефоне 25), записи по кругу: рисунок держит свой
  // пул по номеру записи i. Смещения x, y в высотах шрифта, s множитель размера, a прозрачность, r наклон.
  const DMG_COLOR = { hit: '#ffffff', crit: '#ffd23f', burn: '#ff8a2e', bleed: '#ff3b3b', poison: '#9be23c', heal: '#3dff7a' }
  const CRIT_WORD = { ru: 'Крит', en: 'Crit', pt: 'Crít' }
  // avg: ударов в среднем; min, max: пределы размера; apex и fade: доли жизни (вершина дуги, начало
  // таяния); rise: высота вершины; punch: толчок рождения, again: толчок прибавки, snap: его время, с.
  const DMG = { avg: 20, min: 0.7, max: 1.6, critK: 1.25, life: 0.95, critLife: 1.2, apex: 0.5, fade: 0.8, rise: 2.4, punch: 1.8, critPunch: 2.3, again: 1.45, snap: 0.2, tilt: -0.13 }
  const dmgKind = (k) => (k !== 'crit' && DMG_COLOR[k] ? k : 'hit')
  const dmgColor = (kind, crit) => { const k = dmgKind(kind); return crit && k === 'hit' ? DMG_COLOR.crit : DMG_COLOR[k] }
  const dmgWord = (lang) => CRIT_WORD[String(lang || (doc && doc.documentElement && doc.documentElement.lang) || 'ru').slice(0, 2).toLowerCase()] || CRIT_WORD.en
  // 12, 2.5, 15.3K, 2.5M; лечение со знаком «+». Порог единицы с запасом на округление: 999999 даёт 1M, не 1000K.
  function dmgText(n, kind) {
    n = Math.abs(+n || 0)
    const short = (v, u) => (v < 100 ? Math.round(v * 10) / 10 : Math.round(v)) + u
    const s = n >= 9995e5 ? short(n / 1e9, 'B') : n >= 9995e2 ? short(n / 1e6, 'M') : n >= 1e4 ? short(n / 1e3, 'K') : String(n < 10 ? Math.round(n * 10) / 10 : Math.round(n))
    return (kind === 'heal' ? '+' : '') + s
  }
  // Размер: вдвое выше среднего примерно на треть крупнее, в пределах min..max.
  const dmgSize = (n, avg) => (avg > 0 ? G.clamp(1 + 0.35 * Math.log2(Math.max(1e-9, n) / avg), DMG.min, DMG.max) : 1)
  // Кадр числа по его возрасту t и времени после толчка pt.
  function dmgMotion(r) {
    const k = Math.min(1, r.t / r.life), q = k / DMG.apex, p = Math.max(0, 1 - r.pt / DMG.snap)
    const f = k > DMG.fade ? (k - DMG.fade) / (1 - DMG.fade) : 0
    r.x = r.side * (0.2 + r.spread * (1 - (1 - k) * (1 - k)))
    r.y = DMG.rise * (1 - (1 - q) * (1 - q))
    r.s = r.size * (1 + (r.punch - 1) * p * p) * (1 - 0.2 * f)
    r.a = 1 - f
    r.r = r.crit ? DMG.tilt : 0
  }
  // pool({ max }): числа на экране. add(ключ цели или null, место {x, y, z}, урон, { crit, kind, color })
  // вернёт запись (новую или ту, к которой прибавилось); tick(dt) двигает и освобождает растаявшие.
  function dmgPool(o) {
    const list = [], hist = {}
    let max = 50, side = 1, born = 0
    const setMax = (n) => { max = G.clamp(Math.round(+n) || 50, 1, 200) }
    setMax(o && o.max)
    const free = (r) => { r.on = false; r.key = null }
    const live = () => { let n = 0; for (const r of list) if (r.on) n++; return n }
    function avg(kind) {
      const h = hist[dmgKind(kind)]
      if (!h || !h.length) return 0
      let s = 0
      for (const v of h) s += v
      return s / h.length
    }
    // Место: свободное среди первых max, иначе самое старое число уступает своё.
    function take() {
      for (let n = live(); n >= max; n--) { let old = null; for (const r of list) if (r.on && (!old || r.born < old.born)) old = r; free(old) }
      for (const r of list) if (!r.on && r.i < max) return r
      const r = { i: list.length, on: false, key: null }
      list.push(r)
      return r
    }
    function add(key, at, amount, opt) {
      opt = opt || {}
      const n = Math.abs(+amount)
      if (!isFinite(n)) return null
      const kind = dmgKind(opt.kind), crit = !!opt.crit, mean = avg(kind), tag = kind + (crit ? '!' : '')
      const h = hist[kind] || (hist[kind] = [])
      h.push(n)
      if (h.length > DMG.avg) h.shift()
      const size = dmgSize(n, mean) * (crit ? DMG.critK : 1), p = at || {}
      if (key != null) {
        for (const r of list) {
          if (!r.on || r.key !== key || r.tag !== tag || r.t >= r.life * DMG.fade) continue
          // Ещё в воздухе: прибавка, новый толчок, число держится у вершины дуги и идёт к цели.
          r.amount += n; r.text = dmgText(r.amount, kind); r.size = Math.max(r.size, size); r.dirty = true
          r.t = Math.min(r.t, r.life * DMG.apex); r.pt = 0; r.punch = DMG.again
          r.tx = +p.x || 0; r.ty = +p.y || 0; r.tz = +p.z || 0
          dmgMotion(r)
          return r
        }
      }
      const r = take(), x = +p.x || 0, y = +p.y || 0, z = +p.z || 0
      side = -side
      Object.assign(r, {
        on: true, key: key == null ? null : key, tag, kind, crit, amount: n, text: dmgText(n, kind), color: opt.color || dmgColor(kind, crit),
        word: crit ? dmgWord() : '', size, side, spread: 1.5 + Math.random() * 0.8, t: 0, pt: 0, punch: crit ? DMG.critPunch : DMG.punch,
        life: crit ? DMG.critLife : DMG.life, born: ++born, fresh: true, dirty: true, ax: x, ay: y, az: z, tx: x, ty: y, tz: z,
      })
      dmgMotion(r)
      return r
    }
    function tick(dt) {
      dt = dt > 0 ? Math.min(0.1, dt) : 0
      const f = 1 - Math.exp(-14 * dt)
      for (const r of list) {
        if (!r.on) continue
        r.t += dt; r.pt += dt
        if (r.t >= r.life) { free(r); continue }
        r.ax += (r.tx - r.ax) * f; r.ay += (r.ty - r.ay) * f; r.az += (r.tz - r.az) * f
        dmgMotion(r)
      }
    }
    return { add, tick, avg, list, get count() { return live() }, get max() { return max }, set max(n) { setMax(n) }, clear() { list.forEach(free) } }
  }
  G.looks.damage = { kinds: ['hit', 'burn', 'bleed', 'poison', 'heal'], colors: DMG_COLOR, words: CRIT_WORD, color: dmgColor, word: dmgWord, text: dmgText, size: dmgSize, pool: dmgPool }

  // ---------- поток игры: Golem.flow ----------

  // Меню по умолчанию в каждой игре: главное меню «Начать игру», кнопка паузы в углу и Esc/P,
  // меню паузы (продолжить, заново, в главное меню, звук, музыка), автопауза при сворачивании,
  // конец игры с «Играть снова» и «В главное меню». __golemProbe.menu: { state, starts, pauses }.
  let flowFrame = null
  let flowCtl = null // пауза потока для подсказки поворота и потери графики
  G.flow = safe('flow', function (opts) {
    const o = opts || {}
    if (o.lang) langOverride = String(o.lang)
    if (boot) boot.started(o.title)
    // orientation: 'portrait' | 'landscape' для подсказки «поверните телефон», false без неё;
    // по умолчанию набор берёт её из соотношения сторон холста игры.
    if (o.orientation !== undefined) orientWant = o.orientation === 'portrait' || o.orientation === 'landscape' ? o.orientation : false
    // В кадре сайта страница вокруг узнаёт ориентацию сразу (закрепит её в полном экране).
    if (o.orientation !== undefined) tellOrientation()
    let state = 'menu', pending = null, pauseBtn = null, musicOn = false
    P.menu = { state, starts: 0, pauses: 0 }
    const call = (name, arg) => { if (typeof o[name] === 'function') { try { return o[name](arg) } catch (e) { gameError(e, 'flow.' + name) } } }
    // Состояние: кнопка паузы, экранные кнопки (видны только в play) и «экран не гаснет» (только в play).
    // Кнопка паузы только на сенсорном экране: на ПК есть Esc и P, кнопка там лишь закрывала панели игры.
    const showPause = () => { if (pauseBtn) pauseBtn.style.display = state === 'play' && G.isTouch ? '' : 'none' }
    const set = (s) => {
      state = s; P.menu.state = s
      showPause()
      flowState = s
      try { applyPad() } catch (e) { warn('touch', e) }
      wakeSet(s === 'play')
    }
    // online: { max, min } и net.js: в меню «Играть по сети» (Golem.net.lobby). В сетевой игре пауза и
    // конец игры цикл не останавливают: хозяин считает мир за всех.
    const net = o.online && G.net && G.net.lobby ? G.net : null
    let online = false
    const halt = () => { if (online) return; if (o.loop && o.loop.pause) o.loop.pause(); call('pause') }
    const run = () => { if (o.loop && o.loop.resume) o.loop.resume(); call('resume') }
    // Музыка играет с первого старта; пауза и «заново» её не перезапускают. Выбор помнится.
    // С audio.js «Звук» и «Музыка» это раздельная громкость (Golem.sound.volume): выключенная музыка
    // играет беззвучно и возвращается без сброса. Без audio.js: «Звук» через mute, музыка стоп и старт.
    const vol = () => (G.sound.volume ? G.sound.volume() : null)
    const was = { sfx: 1, music: 0.7 } // громкость до выключения
    const sfxOn = () => !G.sound.muted && (!vol() || vol().sfx > 0)
    const wantMusic = () => {
      if (!o.music) return false
      if (!vol()) return G.store.get('_music', true) !== false
      // Старый выбор «музыка выключена» (ключ _music) переезжает в громкость музыки.
      if (G.store.get('_music', true) === false) { G.sound.volume({ music: 0 }); G.store.set('_music', undefined) }
      return !G.sound.muted && vol().music > 0
    }
    function music(on) {
      if (on && !musicOn && o.music && (vol() || wantMusic())) { G.sound.music.start(o.music); musicOn = true }
      if (!on && musicOn) { G.sound.music.stop(); musicOn = false }
    }
    // Главное меню (golem-title.js) только по mainMenu (движки жанров передают его сами); без него или false —
    // прежняя карточка: свои игры (витрина посадки и др.) не меняются (Дима 01.12). В меню музыка игры
    // тише (music.trim, громкость игрока не трогает) и начинается с первого касания меню.
    const mm = o.mainMenu && G.title && G.title.prepare ? G.title.prepare(o.mainMenu) : null
    if (!o.mainMenu && G.title && G.title.prepare) G.title.prepare(false)
    if (boot) boot.colors()
    let menuTrim = null
    function quiet(on) {
      const M = G.sound.music
      if (!M || typeof M.trim !== 'function') return
      if (on && menuTrim == null) { menuTrim = M.trim(); M.trim(menuTrim - 7) } else if (!on && menuTrim != null) { M.trim(menuTrim); menuTrim = null }
    }
    function flipSound() {
      if (!vol()) return G.sound.mute()
      if (sfxOn()) { was.sfx = vol().sfx; G.sound.volume({ sfx: 0 }) } else {
        if (G.sound.muted) G.sound.mute(false)
        if (!(vol().sfx > 0)) G.sound.volume({ sfx: was.sfx || 1 })
      }
    }
    function flipMusic() {
      if (!vol()) { const v = !wantMusic(); G.store.set('_music', v); return music(v && state !== 'menu') }
      if (wantMusic()) { was.music = vol().music; return G.sound.volume({ music: 0 }) }
      if (G.sound.muted) G.sound.mute(false)
      G.sound.volume({ music: was.music || 0.7 })
      if (state !== 'menu') music(true) // песня уже играет: громкость вернулась, перезапуска нет
    }
    // where: 'pause' у меню паузы: там ещё строки экранных кнопок (автоогонь, размер, видимость).
    function toggles(card, where) {
      const row = el('div', 'golem-togs', card)
      const items = []
      const mk = (icon, label, get, flip) => {
        const b = el('button', 'golem-tog', row)
        b.type = 'button'
        const draw = () => { const v = get(); b.textContent = icon[v ? 0 : 1] + ' ' + label; b.className = 'golem-tog' + (v ? '' : ' off'); if (b !== items[0]) b.disabled = !vol() && !!G.sound.muted }
        on(b, 'click', (e) => { e.stopPropagation(); flip(); items.forEach((x) => x.draw()) })
        b.draw = draw
        items.push(b)
      }
      mk(['🔊', '🔇'], word('sound'), sfxOn, flipSound)
      if (o.music) mk(['🎵', '🎵'], word('music'), wantMusic, flipMusic)
      items.forEach((x) => x.draw())
      if (where === 'pause') { try { touchToggles(row) } catch (e) { warn('touch menu', e) } }
      fullToggle(row, card)
    }
    function begin(netGame) {
      // Ещё в жесте «Начать игру»: на телефоне полный экран (страница сама по себе), один раз.
      try { autoFull() } catch (e) { warn('fullscreen', e) }
      online = !!netGame
      P.menu.starts++
      quiet(false)
      // start({ online }) только у игр с online: прежние start(level) аргумента не ждут.
      call('start', net ? { online } : undefined)
      set('play')
      music(true)
      run()
      // Ориентация по холсту видна, когда игра уже построила сцену.
      tellOrientation()
    }
    function menu() {
      if (online) net.leave()
      online = false
      set('menu'); halt(); call('menu')
      const lobby = () => net.lobby(o.online).then((r) => (r === 'online' ? begin(true) : r === 'solo' ? begin(false) : menu()))
      if (mm) {
        // Главное меню: «Играть», уровни (value { level }), «По сети», настройки, как играть.
        quiet(true)
        // «По сети» в главном меню: шаги сети окном в самом меню (view от golem-title.js), меню не закрывается.
        const inMenu = (x) => net.lobby(Object.assign({}, o.online, x))
        const main = Object.assign({}, mm, { online: net ? inMenu : false, hasMusic: !!o.music, toggles, extras: (row, card) => { touchToggles(row); fullToggle(row, card) }, music: () => { if (state === 'menu') music(true) } })
        return G.screens.start({ title: o.title, subtitle: o.subtitle, controls: o.controls, button: o.button || word('play'), main })
          .then((v) => {
            if (v && v.net === 'online' && net) return begin(true)
            if (v === 'net' && net) return lobby()
            if (v && typeof v === 'object' && v.level != null && typeof mm.pick === 'function') { try { mm.pick(v.level) } catch (e) { gameError(e, 'flow.pick') } }
            return begin(false)
          })
      }
      return G.screens.start({ title: o.title, subtitle: o.subtitle, controls: o.controls, button: o.button || word('start'), buttons: net ? [{ text: net.text('online'), value: 'net' }] : undefined, content: toggles })
        .then((v) => (v === 'net' ? lobby() : begin(false)))
    }
    // Связь с комнатой пропала посреди игры: игра идёт дальше одна, игроку говорим и ведём в меню.
    if (net) net.on('lost', () => {
      if (!online) return
      online = false
      if (state === 'play' && !current) { set('pause'); halt(); G.screens.show({ title: net.text('lost'), button: net.text('menu') }).then(() => menu()) }
    })
    function pause() {
      if (state !== 'play' || current) return
      P.menu.pauses++
      set('pause'); halt()
      G.screens.show({ title: word('paused'), button: word('go'), buttons: [online ? null : { text: word('restart'), value: 'restart' }, { text: word('menu'), value: 'menu' }].filter(Boolean), content: (card) => toggles(card, 'pause'), cls: 'golem-pause' })
        .then((v) => { if (v === 'restart') begin(); else if (v === 'menu') menu(); else { set('play'); run() } })
    }
    // over/win: звук, экран с «Играть снова» и «В главное меню»; Promise до начала новой игры.
    function end(kind, so) {
      if (pending) return pending
      set(kind); halt()
      if (mm) G.title.note(kind, so) // рекорд и последний результат на главном экране
      if (!so || so.sound !== false) G.sound.play(kind === 'win' ? 'win' : 'lose')
      pending = G.screens[kind](Object.assign({}, so, { buttons: [{ text: word('menu'), value: 'menu' }] }))
        .then((v) => { pending = null; return v === 'menu' ? menu() : begin(online && net.online) })
      return pending
    }
    ready(() => {
      css()
      pauseBtn = el('button', 'golem-ui golem-pausebtn', doc.body)
      if (doc.body.classList) doc.body.classList.add('golem-flow')
      pauseBtn.type = 'button'
      pauseBtn.innerHTML = iconSvg('pause')
      pauseBtn.title = word('paused')
      on(pauseBtn, 'click', (e) => { e.stopPropagation(); pause() })
      set(state)
    })
    flowFrame = () => { if (state === 'play' && fresh.pause) pause() }
    flowCtl = { pause: () => pause(), touch: showPause, get state() { return state } }
    // Esc или P в меню паузы продолжают игру.
    on(root, 'keydown', (e) => {
      pauseKey = state === 'pause' && current && !e.repeat && (keymap.pause || []).indexOf(e.code || e.key) >= 0 ? e : null
      if (pauseKey) current.go()
    }, true)
    on(doc, 'visibilitychange', () => { if (doc.visibilityState === 'hidden') pause() })
    // Уход со страницы и сворачивание приложения на iOS (pagehide): пауза, Golem.store уже записан.
    on(root, 'pagehide', () => pause())
    // Музыка игры (песня v2 настроения и её сэмплы) качается, пока стоит меню: на «Начать игру» без паузы.
    if (o.music && G.sound.music && G.sound.music.prefetch) { try { G.sound.music.prefetch(o.music) } catch (e) { warn('music.prefetch', e) } }
    menu()
    return {
      pause, menu,
      resume: () => { if (state === 'pause' && current) current.close() },
      over: (s) => end('over', s),
      win: (s) => end('win', s),
      get state() { return state },
      get online() { return online },
    }
  }, () => ({ pause: noop, menu: resolved, resume: noop, over: resolved, win: resolved, state: 'play', online: false }))

  // ---------- проверка ботом: Golem.test ----------

  // Игра описывает своё состояние и бота, который её проходит. Набор бота сам не запускает:
  // его зовёт сервер через __golemProbe.runAutoplay. Бот играет тем же вводом, что игрок.
  let stateFn = null, botFn = null
  // Точки проверки (Дима 20.11.2026: «бот проверяет игру целиком только в первый раз, дальше
  // только исправленное место; если это босс, сразу к нему»): Golem.test.focus('boss', fn),
  // run_game({ focus: 'boss' }) зовёт fn после меню, и бот играет уже оттуда.
  const focusFns = {}
  const never = () => new Promise(noop) // после конца прохождения бот просто замирает
  // Копия в JSON: безопасно отдать наружу и не меняется вместе с игрой.
  function json(v, limit) {
    if (v === undefined) return null
    const s = JSON.stringify(v)
    if (s === undefined) return null
    if (limit && s.length > limit) return s.slice(0, limit) + '…'
    return JSON.parse(s)
  }
  P.state = function () {
    if (!stateFn) return null
    try {
      const v = stateFn()
      return v == null ? null : json(v)
    } catch (e) {
      logError('test.state', e)
      return null
    }
  }
  function report(event, data) {
    try {
      let d
      try { d = json(data, 2000) } catch (_) { d = String(data).slice(0, 2000) }
      capPush(P.reports, { event: String(event).slice(0, 100), data: d, t: stamp() }, MAX_REPORTS)
    } catch (_) {}
  }

  // Синтетический щелчок мыши: pointer-события для canvas и набора, mouse-события для Phaser.
  function synth(target, type, x, y, buttons) {
    if (!target || !target.dispatchEvent) return
    const init = {
      bubbles: true, cancelable: true, composed: true, view: root, detail: 1,
      clientX: x, clientY: y, screenX: x, screenY: y, button: 0, buttons,
      pointerId: 1, pointerType: 'mouse', isPrimary: true, pressure: buttons ? 0.5 : 0,
    }
    const C = (type.indexOf('pointer') === 0 && root.PointerEvent) || root.MouseEvent || root.Event
    try { target.dispatchEvent(new C(type, init)) } catch (e) { warn('bot.tap ' + type, e) }
  }
  function pointTarget(x, y) {
    let t = null
    try { t = doc.elementFromPoint ? doc.elementFromPoint(x, y) : null } catch (_) {}
    return t || doc.querySelector('canvas') || doc.body
  }
  function commonParent(a, b) {
    for (let n = a; n; n = n.parentNode) for (let m = b; m; m = m.parentNode) if (m === n) return n
    return null
  }
  // Действия на Enter или пробеле (по умолчанию jump и action) закрывают открытый экран, как клавиша.
  const closesScreen = (a) => (keymap[a] || []).some((c) => c === 'Enter' || c === 'Space')

  function makeBot(r) {
    const holds = new Set()
    // Пауза бота. После конца прохождения бот замирает, но always (отпустить мышь) срабатывает.
    const later = (ms, fn, always) => {
      if (!r.alive) return never()
      return new Promise((resolve) => {
        setTimeout(() => {
          if (!r.alive && !always) return
          try { if (fn) fn() } catch (e) { warn('bot', e) }
          if (r.alive) resolve()
        }, Math.max(0, +ms || 0))
      })
    }
    const ms = (v, def) => (v == null || !isFinite(v) ? def : Math.max(0, +v))
    return {
      // Нажать и отпустить через ms. Под открытым экраном: Enter/пробел его закрывают, прочее теряется.
      press(action, time) {
        if (!r.alive) return never()
        const a = String(action)
        if (current) {
          if (closesScreen(a) && current.go) current.go()
          return later(ms(time, 80))
        }
        botDown(a)
        return later(ms(time, 80), () => botUp(a))
      },
      hold(action, on) {
        if (!r.alive) return
        const a = String(action)
        if (on === undefined || on) {
          if (holds.has(a)) return
          holds.add(a)
          if (current && closesScreen(a) && current.go) current.go()
          botDown(a, !!current)
        } else if (holds.delete(a)) botUp(a)
      },
      wait: (time) => later(ms(time, 0)),
      // Касание по координатам окна: событие уходит элементу под точкой (холст, кнопка, экран).
      tap(x, y, time) {
        if (!r.alive) return never()
        x = +x || 0; y = +y || 0
        const down = pointTarget(x, y)
        synth(down, 'pointerdown', x, y, 1)
        synth(down, 'mousedown', x, y, 1)
        return later(ms(time, 50), () => {
          const up = pointTarget(x, y)
          synth(up, 'pointerup', x, y, 0)
          synth(up, 'mouseup', x, y, 0)
          synth(commonParent(down, up), 'click', x, y, 0)
        }, true)
      },
      look(dx, dy) {
        if (!r.alive) return
        lookPend.dx += +dx || 0
        lookPend.dy += +dy || 0
      },
      state: () => P.state(),
      report: (event, data) => report(event, data),
      // Мастерство 0..1 от сервера: 1 играет как может, 0.5 «средний игрок» (позже реагирует, ошибается).
      // Прочитал его бот игры — сервер знает, что проход «средне» что-то покажет, и делает его.
      get skill() { r.usedSkill = true; return r.skill },
    }
  }

  // runAutoplay({ timeoutMs, skill }) → { result: 'win' | 'lose' | 'timeout' | 'error', seconds, error?, usesSkill? }
  P.runAutoplay = safe('runAutoplay', function (opts) {
    if (run) return run.promise
    if (!botFn) return Promise.resolve({ result: 'error', seconds: 0, error: 'no bot: the game did not call Golem.test.autoplay' })
    const t0 = now()
    const limit = opts && opts.timeoutMs > 0 ? +opts.timeoutMs : 60000
    const sk = opts && opts.skill != null ? +opts.skill : 1
    const r = { alive: true, skill: isFinite(sk) ? Math.min(1, Math.max(0, sk)) : 1, usedSkill: false }
    let timer = 0, grace = 0
    r.promise = new Promise((resolve) => {
      r.finish = (result, extra) => {
        if (!r.alive) return
        r.alive = false
        if (run === r) run = null
        clearTimeout(timer)
        clearTimeout(grace)
        Object.keys(botHeld).forEach((a) => { botHeld[a] = 0 })
        resolve(Object.assign({ result, seconds: Math.round((now() - t0) / 10) / 100 }, r.usedSkill ? { usesSkill: true } : null, r.focus ? { focus: r.focus } : null, extra))
      }
    })
    run = r
    timer = setTimeout(() => r.finish('timeout'), limit)
    // Точка проверки: сначала её функция (может вернуть Promise), потом бот.
    const fname = opts && typeof opts.focus === 'string' ? opts.focus.slice(0, 40) : ''
    let ready = Promise.resolve()
    if (fname) {
      const points = Object.keys(focusFns)
      if (!focusFns[fname]) r.focus = { name: fname, status: 'missing', points }
      else {
        r.focus = { name: fname, status: 'ok', points }
        try { ready = Promise.resolve(focusFns[fname]()) } catch (e) { ready = Promise.reject(e) }
        ready = ready.catch((e) => { logError('test.focus', e); r.focus = { name: fname, status: 'error', error: errText(e), points } })
      }
    }
    // Бот закончил без итога: итог по состоянию игры или экран победы/проигрыша чуть позже.
    const byState = () => {
      const s = P.state()
      if (s && s.won) r.finish('win')
      else if (s && s.lost) r.finish('lose')
      return !r.alive
    }
    let out
    out = ready.then(() => (r.alive ? botFn(makeBot(r)) : null))
    out.then((v) => {
      if (!r.alive) return
      if (v === 'win' || v === 'lose') return r.finish(v)
      if (byState()) return
      grace = setTimeout(() => {
        if (!byState()) r.finish('timeout', { note: 'the bot finished without a result: it did not return win/lose, and there was no win or lose screen' })
      }, Math.min(2000, Math.max(0, t0 + limit - now())))
    }, (e) => {
      const extra = { error: errText(e) }
      const stack = stackOf(e)
      if (stack) extra.stack = stack
      r.finish('error', extra)
    })
    return r.promise
  }, () => Promise.resolve({ result: 'error', seconds: 0, error: 'kit failure while starting the bot' }))

  G.test = {
    // state(() => ({ score, lives, level, won, lost })): что видит бот. Без аргумента: текущее состояние.
    state: safe('test.state', (fn) => {
      if (typeof fn === 'function') { stateFn = fn; return }
      if (fn !== undefined) return warn('test.state', new Error('a function is needed: Golem.test.state(() => ({ score, won, lost }))'))
      return P.state()
    }, null),
    // autoplay(async (bot) => 'win' | 'lose'): бот, сам набор его не запускает.
    autoplay: safe('test.autoplay', (fn) => {
      if (typeof fn !== 'function') return warn('test.autoplay', new Error('a function is needed: Golem.test.autoplay(async (bot) => {})'))
      botFn = fn
      P.hasAutoplay = true
    }),
    report: safe('test.report', report),
    // focus('boss', () => { level = 3; spawnBoss() }): точка проверки для run_game({ focus: 'boss' }).
    focus: safe('test.focus', (name, fn) => {
      if (typeof name !== 'string' || !name || typeof fn !== 'function') return warn('test.focus', new Error("a name and a function are needed: Golem.test.focus('boss', () => startBoss())"))
      focusFns[name.slice(0, 40)] = fn
    }),
  }

  // ---------- съёмочный режим: #grec=30 ----------

  // Покадровая съёмка превью (scripts/golem-record.mjs), не для игр. Адрес с хвостом #grec=<кадров
  // в секунду>[&gseed=<зерно>]: performance.now, Date.now, requestAnimationFrame, setTimeout и
  // setInterval идут только по команде await __golemRec.step(n): ровно 1/fps с на кадр, таймеры по
  // порядку срока (между ними доходят микрозадачи, async-бот живёт как обычно), потом кадры
  // requestAnimationFrame. Math.random с зерном, звук молчит. Набор, Phaser, three, бот и код игры
  // видят одни часы, поэтому дубль повторяется кадр в кадр при любой скорости машины.
  // Без хвоста функция ничего не трогает и отдаёт null.
  function recClock(win) {
    let hash = ''
    try { hash = String((win.location && win.location.hash) || '') } catch (_) {}
    const m = /[#&]grec=(\d+(?:\.\d+)?)/.exec(hash)
    if (!m || !win.performance) return null
    const fps = Math.min(120, Math.max(1, +m[1] || 30))
    const sm = /[#&]gseed=(\d+)/.exec(hash)
    const seed = sm ? +sm[1] >>> 0 : 1
    const real = { timeout: win.setTimeout && win.setTimeout.bind(win), dateNow: Date.now() }
    const timers = new Map(), afters = []
    let frames = new Map(), vt = 0, frame = 0, nextId = 1, busy = null
    // Случайность с зерном (mulberry32, как M.rng в mech.js).
    let s = seed || 1
    Math.random = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
    const set = (obj, key, value) => { try { Object.defineProperty(obj, key, { value, configurable: true, writable: true }) } catch (_) { obj[key] = value } }
    set(win.performance, 'now', () => vt)
    set(Date, 'now', () => Math.floor(real.dateNow + vt))
    set(win, 'requestAnimationFrame', (cb) => { const id = nextId++; frames.set(id, cb); return id })
    set(win, 'cancelAnimationFrame', (id) => { frames.delete(id) })
    const later = (fn, ms, args, every) => {
      if (typeof fn !== 'function') return 0
      const id = nextId++
      timers.set(id, { id, at: vt + Math.max(0, +ms || 0), fn, args, every })
      return id
    }
    set(win, 'setTimeout', (fn, ms, ...args) => later(fn, ms, args, 0))
    set(win, 'setInterval', (fn, ms, ...args) => later(fn, ms, args, Math.max(1, +ms || 0)))
    set(win, 'clearTimeout', (id) => { timers.delete(id) })
    set(win, 'clearInterval', (id) => { timers.delete(id) })
    // Настоящая граница задачи: между таймерами доходят все микрозадачи (продолжения await бота).
    const Ch = win.MessageChannel
    const ch = Ch ? new Ch() : null
    const waiting = []
    // ref/unref есть только у портов node (тесты): канал держит процесс, лишь пока ждёт.
    const hold = (on) => { const p = ch && ch.port1; if (p && p.ref && p.unref) { if (on) p.ref(); else p.unref() } }
    if (ch) { ch.port1.onmessage = () => { const r = waiting.shift(); if (!waiting.length) hold(false); if (r) r() }; hold(false) }
    const yieldTask = () => new Promise((r) => { if (ch) { waiting.push(r); hold(true); ch.port2.postMessage(0) } else if (real.timeout) real.timeout(r, 0); else r() })
    const call = (where, fn, args) => { try { fn.apply(win, args) } catch (e) { say('error', 'capture, ' + where + ':', e); logError(where, e) } }
    function due(until) {
      let best = null
      timers.forEach((t) => { if (t.at <= until && (!best || t.at < best.at || (t.at === best.at && t.id < best.id))) best = t })
      return best
    }
    async function one() {
      const until = ((frame + 1) * 1000) / fps
      for (let guard = 0, t = due(until); t && guard < 10000; guard++, t = due(until)) {
        vt = Math.max(vt, t.at)
        if (t.every) t.at += t.every
        else timers.delete(t.id)
        call('timer', t.fn, t.args)
        await yieldTask()
      }
      vt = until
      frame++
      const list = frames
      frames = new Map()
      list.forEach((cb) => call('frame', cb, [vt]))
      afters.slice().forEach((fn) => call('rec', fn, [frame, vt]))
      await yieldTask()
    }
    // step(n): n кадров подряд (пропуск начала одним вызовом). Шаги идут по очереди, без наложения.
    async function steps(n) {
      for (let i = 0, k = Math.max(1, Math.min(100000, Math.floor(+n) || 1)); i < k; i++) await one()
      return frame
    }
    const api = {
      fps, seed,
      step: (n) => (busy = (busy || Promise.resolve()).then(() => steps(n))),
      // after(fn): fn(frame, ms) после каждого кадра (наложения rec.js); вернёт отписку.
      after: (fn) => { afters.push(fn); return () => { const i = afters.indexOf(fn); if (i >= 0) afters.splice(i, 1) } },
      get frame() { return frame },
      get time() { return vt },
      get pending() { return timers.size },
    }
    try { Object.defineProperty(win, '__golemRec', { value: api, configurable: true }) } catch (_) { win.__golemRec = api }
    return api
  }

  // ---------- телефон: качество, вырез, жесты, полный экран, поворот, потеря графики ----------

  // Всё работает само, игре писать ничего не нужно. Чистая логика ниже (Golem.device._lib) под тестами.

  // viewport: значения игры остаются, обязательные ставятся поверх. cover включает
  // env(safe-area-inset-*) на iPhone, maximum-scale=1 убирает приближение при фокусе поля ввода
  // на iOS, user-scalable=no щипок там, где браузер его слушает.
  const VIEWPORT_ADD = { width: 'device-width', 'initial-scale': '1' }
  const VIEWPORT_SET = { 'maximum-scale': '1', 'user-scalable': 'no', 'viewport-fit': 'cover' }
  function mergeViewport(content) {
    const list = [], at = Object.create(null)
    String(content || '').split(/[,;]/).forEach((part) => {
      const m = /^\s*([a-z-]+)\s*(?:=\s*(\S*))?\s*$/i.exec(part)
      if (!m) return
      const k = m[1].toLowerCase()
      if (k in at) list[at[k]][1] = m[2] || ''
      else { at[k] = list.length; list.push([k, m[2] || '']) }
    })
    Object.keys(VIEWPORT_ADD).forEach((k) => { if (!(k in at)) { at[k] = list.length; list.push([k, VIEWPORT_ADD[k]]) } })
    Object.keys(VIEWPORT_SET).forEach((k) => {
      if (k in at) list[at[k]][1] = VIEWPORT_SET[k]
      else { at[k] = list.length; list.push([k, VIEWPORT_SET[k]]) }
    })
    return list.map((p) => (p[1] ? p[0] + '=' + p[1] : p[0])).join(',')
  }

  // Режим качества на весь набор: high, mid, low. dpr: предел для 3D (look3d, three через fit),
  // dpr2d: для холста 2D, tex: наибольшая сторона текстуры и картинки.
  const TIERS = { high: { dpr: 2, dpr2d: 2, tex: 4096 }, mid: { dpr: 1.5, dpr2d: 2, tex: 2048 }, low: { dpr: 1, dpr2d: 1.5, tex: 1024 } }
  const TIER_ORDER = ['high', 'mid', 'low']
  const SOFT_GPU = /swiftshader|llvmpipe|softpipe|software|basic render/i
  // Видеокарты слабых телефонов (строка UNMASKED_RENDERER_WEBGL): Mali-4xx, T6xx-T8xx, G31, G51, G52;
  // Adreno 1xx-4xx и 50x-51x; PowerVR; VideoCore.
  const WEAK_GPU = /mali-(4\d\d|t[6-8]\d\d|g(31|51|52)(?!\d))|adreno\D*([1-4]\d\d|5[01]\d)(?!\d)|powervr|videocore/i
  // i: { cores, mem (ГБ), touch, ios, rec, soft, gpu, maxTex } → { tier, soft, why, dpr, dpr2d, maxTexture }.
  // Сенсорный экран сразу mid, компьютер high; low: программный WebGL, слабая видеокарта, до 2 ГБ,
  // мало ядер (телефон до 4, компьютер до 2; на iOS число ядер занижено и не в счёт), текстуры до 2048.
  function pickQuality(i) {
    i = i || {}
    const gpu = String(i.gpu || ''), why = []
    const soft = !!i.soft || SOFT_GPU.test(gpu)
    let tier = i.touch ? 'mid' : 'high'
    if (i.touch) why.push('touch screen')
    const low = (r) => { tier = 'low'; why.push(r) }
    if (soft) low('software WebGL')
    else if (!i.rec && WEAK_GPU.test(gpu)) low('weak GPU')
    if (i.mem > 0 && i.mem <= 2) low('memory ' + i.mem + ' GB')
    if (!i.ios && i.cores > 0 && i.cores <= (i.touch ? 4 : 2)) low('cores ' + i.cores)
    if (i.maxTex > 0 && i.maxTex < 4096) low('textures up to ' + i.maxTex)
    const t = TIERS[tier]
    return { tier, soft, why, dpr: t.dpr, dpr2d: t.dpr2d, maxTexture: i.maxTex > 0 ? Math.min(t.tex, i.maxTex) : t.tex }
  }
  // Частота кадров: окна по span секунд (2), кадр дольше 0,25 с (вкладка спала, кадр за экраном)
  // окно сбрасывает. Два окна подряд ниже min (40 к/с): true, качество на ступень вниз. Ровные
  // 30 к/с (почти все кадры 28-37 мс) это предел экрана в экономии заряда (iPhone, Android), а не
  // перегрузка: такое окно медленным не считается.
  function fpsWatch(o) {
    const span = (o && o.span) || 2, min = (o && o.min) || 40
    let n = 0, t = 0, slow = 0, even = 0
    return (dt) => {
      if (!(dt > 0) || dt > 0.25) { n = 0; t = 0; even = 0; return false }
      n++
      t += dt
      if (dt >= 0.028 && dt <= 0.037) even++
      if (t < span) return false
      const fps = n / t, capped = even >= n * 0.85
      n = 0
      t = 0
      even = 0
      slow = fps < min && !capped ? slow + 1 : 0
      if (slow < 2) return false
      slow = 0
      return true
    }
  }
  // Безопасная часть окна W×H при полях s (вырез, скругления, полоска «Домой»): { x, y, w, h }.
  // Поля съели больше половины окна (кривой замер): окно целиком.
  function safeBox(W, H, s) {
    s = s || {}
    const l = Math.max(0, +s.left || 0), r = Math.max(0, +s.right || 0), t = Math.max(0, +s.top || 0), b = Math.max(0, +s.bottom || 0)
    const w = W - l - r, h = H - t - b
    if (w < W * 0.5 || h < H * 0.5) return { x: 0, y: 0, w: W, h: H }
    return { x: l, y: t, w, h }
  }
  // Экранная клавиатура (имя для рекорда) уменьшает высоту окна: пока поле в фокусе и ширина та же,
  // игра остаётся прежнего размера и не прыгает. Поворот и закрытие клавиатуры проходят сразу.
  function stableSize(prev, next, typingNow) {
    if (typingNow && prev && next.w === prev.w && next.h < prev.h) return { w: prev.w, h: prev.h }
    return next
  }
  // Ориентация по соотношению сторон: заметно шире альбом, заметно выше портрет, около квадрата любая.
  function orientOf(w, h) {
    if (!(w > 0 && h > 0)) return null
    const a = w / h
    return a >= 1.2 ? 'landscape' : a <= 0.83 ? 'portrait' : null
  }
  // Окно w×h в другой ориентации, чем нужно игре (с запасом 10 %). devLandscape: как повёрнут сам
  // телефон (null неизвестно); уже как надо, значит поворот не поможет.
  function needRotate(want, w, h, devLandscape) {
    if (typeof devLandscape === 'boolean' && devLandscape === (want === 'landscape')) return false
    if (want === 'landscape') return h > w * 1.1
    if (want === 'portrait') return w > h * 1.1
    return false
  }
  // Кнопка «Во весь экран» в меню: api (Android, компьютер, iPad), hint (на iPhone Fullscreen API
  // для страницы нет: подсказка «На экран „Домой“»), none (игра в кадре, где решает страница вокруг;
  // уже на весь экран как приложение; бот и съёмка).
  function fullscreenMode(e) {
    e = e || {}
    if (e.off || e.framed || e.standalone) return 'none'
    if (e.api) return 'api'
    return e.iphone ? 'hint' : 'none'
  }
  // Размер картинки w×h под предел max по большей стороне; null, если уменьшать не надо.
  function shrinkSize(w, h, max) {
    if (!(w > 0 && h > 0 && max > 0) || (w <= max && h <= max)) return null
    const k = max / Math.max(w, h)
    return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) }
  }

  const NAV = root.navigator || {}
  const UA = String(NAV.userAgent || '')
  const IPHONE = /iPhone|iPod/.test(UA)
  const IOS = IPHONE || /iPad/.test(UA) || (/Macintosh/.test(UA) && NAV.maxTouchPoints > 1)
  const BOT = (() => { try { return !!NAV.webdriver } catch (_) { return false } })() // бот-проходчик на сервере
  const GTEST = (() => { try { return /[#&]gtest=/.test(String((root.location && root.location.hash) || '')) } catch (_) { return false } })()
  function framed() { try { return root.top !== root } catch (_) { return true } }
  // Уже на весь экран: значок на экране «Домой» (PWA), приложение Capacitor.
  function standalone() {
    try {
      if (NAV.standalone === true) return true
      const cap = root.Capacitor
      if (cap && (typeof cap.isNativePlatform === 'function' ? cap.isNativePlatform() : cap.isNative)) return true
      return !!(root.matchMedia && root.matchMedia('(display-mode: standalone)').matches)
    } catch (_) { return false }
  }

  // ----- качество -----

  const Q = { tier: '', auto: true, info: null, res: null, cbs: [] }
  // Видеокарта и предел текстур: короткий холст WebGL, сразу отпускается (один раз на страницу).
  function probeGpu() {
    const out = { gpu: '', maxTex: 0 }
    try {
      const c = doc.createElement('canvas')
      const gl = c.getContext && (c.getContext('webgl2') || c.getContext('webgl'))
      if (!gl) return out
      // Firefox отдаёт настоящее имя в RENDERER, а расширение помечает устаревшим.
      const e = !/firefox/i.test(UA) && gl.getExtension('WEBGL_debug_renderer_info')
      out.gpu = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '')
      out.maxTex = +gl.getParameter(gl.MAX_TEXTURE_SIZE) || 0
      const lose = gl.getExtension('WEBGL_lose_context')
      if (lose) lose.loseContext()
    } catch (_) {}
    return out
  }
  function ensureQ() {
    if (Q.tier) return
    const g = probeGpu()
    Q.info = { cores: +NAV.hardwareConcurrency || 0, mem: +NAV.deviceMemory || 0, touch: !!G.isTouch, ios: IOS, rec: !!REC, gpu: g.gpu, maxTex: g.maxTex }
    Q.res = pickQuality(Q.info)
    Q.tier = Q.res.tier
  }
  function setTier(t) {
    ensureQ()
    if (!TIERS[t] || t === Q.tier) return
    Q.tier = t
    queueResize()
    Q.cbs.slice().forEach((cb) => { try { cb(t) } catch (e) { gameError(e, 'quality') } })
  }
  function stepDown() {
    ensureQ()
    const i = TIER_ORDER.indexOf(Q.tier)
    if (i >= 0 && i < TIER_ORDER.length - 1) setTier(TIER_ORDER[i + 1])
  }
  // Картинка больше предела (по умолчанию maxTexture): копия на холсте меньшего размера, иначе та же.
  function shrinkImage(img, max) {
    max = max > 0 ? max : G.quality.maxTexture
    const w = img && (img.naturalWidth || img.videoWidth || img.width), h = img && (img.naturalHeight || img.videoHeight || img.height)
    const s = shrinkSize(w, h, max)
    if (!s) return img
    const c = doc.createElement('canvas')
    c.width = s.w
    c.height = s.h
    const x = c.getContext && c.getContext('2d')
    if (!x) return img
    x.imageSmoothingQuality = 'high'
    x.drawImage(img, 0, 0, s.w, s.h)
    return c
  }
  // Golem.quality: tier и пределы читаются когда угодно (первое чтение мерит устройство). Набор сам
  // опускает качество по частоте кадров во время игры, и у игр на look3d тоже: замер один, look3d
  // идёт за ступенью (onChange) и сообщает свою смену сюда (note). set(tier) фиксирует качество
  // руками (и явное quality в look3d), onChange(cb) на смену ступени.
  G.quality = {
    get tier() { ensureQ(); return Q.tier },
    get dpr() { ensureQ(); return TIERS[Q.tier].dpr },
    get dpr2d() { ensureQ(); return TIERS[Q.tier].dpr2d },
    // В съёмке текстуры не уменьшаются: ролик для магазина в полном качестве при любой ступени.
    get maxTexture() { ensureQ(); const m = TIERS[REC ? 'high' : Q.tier].tex; return Q.info.maxTex > 0 ? Math.min(m, Q.info.maxTex) : m },
    get soft() { ensureQ(); return Q.res.soft },
    get auto() { return Q.auto },
    get info() { ensureQ(); return JSON.parse(JSON.stringify(Object.assign({}, Q.info, { why: Q.res.why }))) },
    set: safe('quality.set', (t) => { if (TIERS[t]) { Q.auto = false; setTier(t) } return G.quality.tier }, 'high'),
    note: safe('quality.note', (t) => { if (Q.auto) setTier(t) }),
    onChange: safe('quality.onChange', (cb) => {
      Q.cbs.push(cb)
      return () => { const i = Q.cbs.indexOf(cb); if (i >= 0) Q.cbs.splice(i, 1) }
    }, () => noop),
    shrink: safe('quality.shrink', shrinkImage, (img) => img),
  }

  // ----- жесты страницы -----

  // CSS страницы (PAGE_CSS) уже запрещает масштаб и прокрутку; это добивает iOS и кадр в чате:
  // щипок (gesturestart есть только в Safari), прокрутку, «резинку» и «потянуть, чтобы обновить»
  // пальцем, меню долгого нажатия и перетаскивание картинки. Поля ввода и прокручиваемые списки
  // (длинная карточка меню, магазин) работают как обычно.
  let scrollOk = false
  function canScroll(t) {
    try {
      const gs = root.getComputedStyle
      for (let n = t; n && n.nodeType === 1 && n !== doc.body && n !== doc.documentElement; n = n.parentNode) {
        if (n.scrollHeight > n.clientHeight + 1 || n.scrollWidth > n.clientWidth + 1) {
          const s = gs ? gs(n) : null
          if (s && /auto|scroll/.test(s.overflowY + ' ' + s.overflowX)) return true
        }
      }
    } catch (_) {}
    return false
  }
  function gestures() {
    on(root, 'pointerdown', (e) => { lastPointer = e.pointerType || '' }, true)
    const block = (e) => { if (e.cancelable && e.preventDefault) e.preventDefault() }
    on(doc, 'gesturestart', block, { passive: false })
    on(doc, 'gesturechange', block, { passive: false })
    on(doc, 'touchstart', (e) => {
      const n = e.touches ? e.touches.length : 1
      scrollOk = n < 2 && (typing(e.target) || canScroll(e.target))
    }, { passive: true, capture: true })
    on(doc, 'touchmove', (e) => { if ((e.touches && e.touches.length > 1) || !scrollOk) block(e) }, { passive: false })
    on(doc, 'contextmenu', (e) => { if (lastPointer && lastPointer !== 'mouse' && !typing(e.target)) block(e) }, true)
    // Перетаскивание картинки долгим нажатием пальца; свои draggable="true" и мышь как раньше.
    on(doc, 'dragstart', (e) => {
      const t = e.target
      if (lastPointer === 'mouse' || !t || !/^(IMG|CANVAS)$/.test(t.tagName || '')) return
      if (!(t.getAttribute && t.getAttribute('draggable') === 'true')) block(e)
    })
    // iOS после закрытия клавиатуры оставляет страницу сдвинутой: возвращаем на место.
    on(doc, 'focusout', () => {
      setTimeout(() => {
        try { if (!typing(doc.activeElement) && (root.scrollY || root.pageYOffset) && root.scrollTo) root.scrollTo(0, 0) } catch (_) {}
        queueResize()
      }, 80)
    }, true)
  }
  // Вибрация: на iOS navigator.vibrate нет совсем, в кадре до первого касания Chrome пишет
  // предупреждение. Обёртка: тихо false без ошибок, после касания настоящая вибрация.
  function vibrateShim() {
    try {
      if (!root.navigator || (NAV.vibrate && NAV.vibrate._golem)) return
      const real = typeof NAV.vibrate === 'function' ? NAV.vibrate.bind(NAV) : null
      const fn = function (pattern) {
        try {
          const ua = NAV.userActivation
          if (!real || (ua && !ua.hasBeenActive)) return false
          return !!real(pattern)
        } catch (_) { return false }
      }
      fn._golem = true
      Object.defineProperty(NAV, 'vibrate', { value: fn, configurable: true, writable: true })
    } catch (_) {}
  }

  // ----- полный экран и поворот -----

  const fsElement = () => doc.fullscreenElement || doc.webkitFullscreenElement || null
  function fsApi() {
    try {
      const de = doc.documentElement
      return !!((doc.fullscreenEnabled || doc.webkitFullscreenEnabled) && (de.requestFullscreen || de.webkitRequestFullscreen))
    } catch (_) { return false }
  }
  function fsMode() {
    return fullscreenMode({ off: !!REC || BOT || GTEST, framed: framed(), standalone: standalone() && !fsElement(), api: fsApi(), iphone: IPHONE })
  }
  function toggleFullscreen(done) {
    const fin = () => { try { if (done) done() } catch (_) {} }
    if (fsElement()) {
      const ex = doc.exitFullscreen || doc.webkitExitFullscreen
      const p = ex && ex.call(doc)
      if (p && p.then) p.then(fin, fin)
      else fin()
      return
    }
    const de = doc.documentElement, req = de.requestFullscreen || de.webkitRequestFullscreen
    if (!req) return fin()
    // Android: во весь экран ориентацию игры можно закрепить.
    const turn = () => {
      const want = wantedOrientation(), so = root.screen && root.screen.orientation
      if (want && so && so.lock) { const q = so.lock(want); if (q && q.catch) q.catch(noop) }
      fin()
    }
    const p = req.call(de, { navigationUI: 'hide' })
    if (p && p.then) p.then(turn, fin)
    else turn()
  }
  // Переключатель в меню Golem.flow рядом со звуком и музыкой.
  function fullToggle(row, card) {
    const mode = fsMode()
    if (mode === 'none') return
    const b = el('button', 'golem-tog', row)
    b.type = 'button'
    if (mode === 'hint') {
      b.textContent = '📲 ' + word('full')
      let tip = null
      on(b, 'click', (e) => {
        e.stopPropagation()
        if (tip) { tip.remove(); tip = null; return }
        tip = el('div', 'golem-fshint', card)
        tip.textContent = word('fsHint')
      })
      return
    }
    const draw = () => { b.textContent = '⛶ ' + word('full'); if (b.setAttribute) b.setAttribute('aria-pressed', fsElement() ? 'true' : 'false') }
    draw()
    on(b, 'click', (e) => { e.stopPropagation(); toggleFullscreen(draw) })
  }
  // Телефон, страница игры сама по себе: первое «Начать игру» (жест игрока) включает полный экран, на
  // Android с ориентацией игры. На iPhone полного экрана для страницы нет: один раз на игру подсказка
  // «На экран „Домой“». В кадре сайта ничего (fsMode 'none'): там полный экран включает страница.
  let autoFullDone = false
  function autoFull() {
    if (autoFullDone || !G.isTouch || !phoneScreen()) return
    const mode = fsMode()
    if (mode === 'none') return
    if (mode === 'api') {
      // Старт не жестом (вход в сетевую игру по таймеру): браузер полный экран не даст, пробуем при
      // следующем старте. Без userActivation (старые браузеры) считаем, что жест был.
      const ua = typeof navigator !== 'undefined' ? navigator.userActivation : null
      if (ua && !ua.isActive) return
      autoFullDone = true
      if (!fsElement()) toggleFullscreen()
      return
    }
    autoFullDone = true
    if (G.store.get('_fshint', false)) return
    G.store.set('_fshint', true)
    toast(word('fsHint'))
  }
  // Плашка поверх игры на 7 с, касание убирает.
  let toastEl = null
  function toast(text, ms) {
    if (!doc.body) return
    css()
    if (toastEl) toastEl.remove()
    const t = (toastEl = el('div', 'golem-ui golem-toast', doc.body))
    t.textContent = text
    const close = () => { t.remove(); if (toastEl === t) toastEl = null }
    on(t, 'click', (e) => { e.stopPropagation(); close() })
    setTimeout(safe('toast', close), ms || 7000)
  }
  // Игра в кадре (страница игры на сайте, посадка): письмо странице вокруг, какая ориентация нужна:
  // { golem: 'orientation', want: 'portrait' | 'landscape' | null }. Страница закрепляет её в полном
  // экране (Android) и проверяет, что письмо пришло из её кадра. Повтор того же не шлём.
  let orientSent
  function tellOrientation() {
    if (!framed()) return
    const par = root.parent
    if (!par || par === root || typeof par.postMessage !== 'function') return
    const want = wantedOrientation() || null
    if (want === orientSent) return
    orientSent = want
    try { par.postMessage({ golem: 'orientation', want }, '*') } catch (e) { warn('orientation', e) }
  }

  // ----- экран не гаснет -----

  // Пока Golem.flow в игре: Screen Wake Lock (iPhone с iOS 16.4, Android). Пауза, меню, итог: отпускаем.
  // Скрытую вкладку браузер отпускает сам, при возврате в игру берём снова. В кадре нужно право
  // screen-wake-lock в allow; нет API или не дали: молча, игра идёт как раньше.
  const WAKE = { want: false, lock: null, busy: false }
  function wakeOff(s) { try { const r = s && s.release(); if (r && r.catch) r.catch(noop) } catch (_) {} }
  function wakeSet(want) {
    WAKE.want = !!want
    const wl = NAV.wakeLock
    if (!wl || typeof wl.request !== 'function') return
    if (!want) { const s = WAKE.lock; WAKE.lock = null; wakeOff(s); return }
    if (WAKE.lock || WAKE.busy || (doc && doc.visibilityState === 'hidden')) return
    WAKE.busy = true
    let p
    try { p = wl.request('screen') } catch (_) { WAKE.busy = false; return }
    Promise.resolve(p).then((s) => {
      WAKE.busy = false
      if (!s) return
      if (!WAKE.want) return wakeOff(s)
      WAKE.lock = s
      try { s.addEventListener('release', () => { if (WAKE.lock === s) WAKE.lock = null }) } catch (_) {}
    }, () => { WAKE.busy = false })
  }

  let orientWant // undefined: по холсту игры; false: без подсказки; 'portrait' | 'landscape'
  // Нужная игре ориентация: явная из Golem.flow, иначе по самому большому холсту, если он вписан
  // с полосами (постоянный размер Golem.fit, Phaser FIT). Холст на всё окно (look3d) подходит к любой.
  function wantedOrientation() {
    if (orientWant !== undefined) return orientWant || null
    try {
      const list = doc.getElementsByTagName ? doc.getElementsByTagName('canvas') : []
      let best = null, area = 0
      for (let i = 0; i < list.length; i++) {
        const r = list[i].getBoundingClientRect()
        if (r.width * r.height > area) { area = r.width * r.height; best = { c: list[i], r } }
      }
      if (!best || area < 1) return null
      if (Math.min(best.r.width / view.w, best.r.height / view.h) > 0.9) return null
      return orientOf(best.c.width, best.c.height)
    } catch (_) { return null }
  }
  function phoneScreen() {
    try { const s = root.screen; return !!s && Math.min(s.width, s.height) < 600 } catch (_) { return false }
  }

  // Заслонка поверх игры: rotate (поверните телефон) или gl (графика сбилась). Ставит игру на паузу.
  let cover = null, coverKind = '', rotSkip = false, rotHits = 0, covered = false
  function showCover(kind, text, button, onButton, cls) {
    if (!doc.body || (cover && coverKind === kind)) return
    hideCover()
    css()
    cover = el('div', 'golem-ui golem-cover golem-cover-' + kind + (cls ? ' ' + cls : ''), doc.body)
    if (kind === 'rotate') el('div', 'golem-phone', cover)
    el('div', 'golem-cover-text', cover).textContent = text
    const b = el('button', 'golem-tog', cover)
    b.type = 'button'
    b.textContent = button
    on(b, 'click', (e) => { e.stopPropagation(); onButton() })
    on(cover, 'contextmenu', (e) => e.preventDefault())
    coverKind = kind
    releaseAll()
    // Golem.loop под заслонкой стоит (как в скрытой вкладке), Golem.flow встаёт на паузу.
    covered = true
    if (flowCtl && flowCtl.state === 'play') flowCtl.pause()
  }
  function hideCover(kind) {
    if (!cover || (kind && coverKind !== kind)) return
    cover.remove()
    cover = null
    coverKind = ''
    covered = false
  }
  // Как повёрнут сам телефон (не окно: кадр в чате может быть любой формы): true альбом, false
  // портрет, null неизвестно. Внутри кадра (orientation) медиазапрос мерит кадр, а не экран.
  function deviceLandscape() {
    try {
      const so = root.screen && root.screen.orientation
      if (so && typeof so.type === 'string') return /landscape/.test(so.type)
      if (typeof root.orientation === 'number') return Math.abs(root.orientation) === 90
    } catch (_) {}
    return null
  }
  // Телефон держат не так, как задумана игра: просим повернуть (две проверки подряд, без мигания
  // при повороте). Окно и сам телефон не той ориентации: если телефон уже повёрнут, а кадр в чате
  // всё равно не той формы, поворот не поможет и подсказки нет. «Играть так» убирает её до
  // перезагрузки. Не мешает боту и съёмке. Пока на месте экран загрузки, подсказки нет: холст игры
  // ещё не получил свой размер, и ориентация по нему угадывается неверно; после ухода загрузки
  // проверка идёт как обычно.
  function rotateCheck() {
    if (coverKind === 'gl') return
    const loading = !!(boot && boot.holds())
    const want = !loading && !rotSkip && !REC && !BOT && !GTEST && !run && G.isTouch && phoneScreen() ? wantedOrientation() : null
    const need = !!want && needRotate(want, view.w, view.h, deviceLandscape())
    rotHits = need ? rotHits + 1 : 0
    if (need && rotHits >= 2) showCover('rotate', word('rotate'), word('rotateSkip'), () => { rotSkip = true; hideCover('rotate') }, 'golem-want-' + want)
    else if (!need) hideCover('rotate')
  }

  // ----- потеря графики (WebGL context lost) -----

  // iOS и Android отбирают контекст WebGL при нехватке памяти и после сворачивания. Отмена события
  // разрешает браузеру вернуть его (three и Phaser сами всё перезальют); на время игра на паузе.
  // Не вернулся за 4 с, пока страница видна: заслонка «Перезапустить».
  const glLost = new Set()
  let glTimer = 0
  function glWatch() {
    on(root, 'webglcontextlost', (e) => {
      if (e.cancelable && e.preventDefault) e.preventDefault()
      const c = e.target
      if (!c || c === root || c === doc) return
      glLost.add(c)
      P.gl = P.gl || { lost: 0, restored: 0 }
      P.gl.lost++
      if (flowCtl && flowCtl.state === 'play') flowCtl.pause()
      glArm()
    }, true)
    on(root, 'webglcontextrestored', (e) => {
      glLost.delete(e.target)
      if (P.gl) P.gl.restored++
      if (!glLost.size) { stopTimer(glTimer); hideCover('gl') }
    }, true)
  }
  function glArm() {
    stopTimer(glTimer)
    glTimer = setTimeout(safe('webgl', () => {
      glLost.forEach((c) => { if (c.isConnected === false) glLost.delete(c) })
      if (!glLost.size) return
      if (doc.visibilityState === 'hidden') return glArm()
      showCover('gl', word('glLost'), word('glReload'), () => { try { root.location.reload() } catch (_) {} })
    }), 4000)
  }

  // Каждый кадр из tick: замер частоты (только в игре; один на весь набор, look3d берёт ступень
  // отсюда) и раз в 16 кадров поворот.
  const fpsDrop = fpsWatch()
  function deviceFrame(raw) {
    if (Q.auto && !REC && !BOT && !hidden && (!flowCtl || flowCtl.state === 'play') && fpsDrop(raw)) stepDown()
    if ((P.frames & 15) === 0) rotateCheck()
  }

  G.device = {
    get ios() { return IOS },
    get iphone() { return IPHONE },
    get framed() { return framed() },
    get standalone() { return standalone() },
    // 'api' | 'hint' | 'none': что показывает переключатель «Во весь экран» в меню.
    get fullscreen() { return fsMode() },
    toggleFullscreen: safe('device.toggleFullscreen', () => toggleFullscreen()),
    // Ориентация игры для подсказки поворота: 'portrait' | 'landscape' | null.
    get orientation() { return wantedOrientation() },
    // Экран сейчас не гаснет (Screen Wake Lock взят во время игры).
    get awake() { return !!WAKE.lock },
    safe: insets,
  }
  Object.defineProperty(G.device, '_lib', { value: { mergeViewport, pickQuality, fpsWatch, safeBox, stableSize, orientOf, needRotate, fullscreenMode, shrinkSize, TIERS, padLayout, iconSvg, icons: Object.keys(ICONS), iconAlias: ICON_ALIAS } })

  // ---------- экран загрузки ----------

  // Набор стоит в <head> и выполняется, пока страница разбирается: сразу ставим тёмный экран поверх
  // игры (ниже заслонки поворота) и держим его, пока игра не готова показать меню. Два шага.
  // 1. Загрузки: вызван Golem.flow или первый экран, шрифты готовы, загрузок fetch, XHR, картинок и
  //    Golem.loading в пути нет 250 мс подряд. Пределы: 8 с после старта и 15 с от запуска.
  // 2. Ровные кадры: первый экран start строится под экраном загрузки (его картинки, сцена меню и
  //    шейдеры собираются, пока их не видно), экран уходит, когда кадры игры идут ровно: ни одного
  //    длиннее 50 мс за последние 250 мс, не меньше трёх кадров после конца загрузок и меню игры
  //    уже проявилось (конечные CSS-анимации игры кончились). Сборка сцены, шейдеры и текстуры на
  //    видеокарте после меню иначе морозят его на секунды. Предел 4 с.
  // Надпись и полоска проявляются через 350 мс, показанные держатся не меньше 500 мс; под ботом без
  // ровных кадров и пределы короче. Цвета экрана из меню игры (bootPalette). Журнал: __golemProbe.loading.
  // Цвета экрана загрузки (стиль заставки Golem): фон, текст, блоки полосы. Их же получает страница вокруг.
  const BOOT_GOLEM = { bg: '#101410', fg: '#c4f0a6', accent: '#8fd36a' }
  const LOAD = { quiet: 250, label: 350, minShow: 500, ownShow: 1200, fade: 150, afterStart: 8000, total: 15000, noStartLoad: 1000, botStart: 1000, botLoad: 2000, botTotal: 8000, bodyWait: 10000, smooth: 250, frameMax: 50, framesAfter: 3, settle: 4000, postStep: 5 }

  // Цвета экрана загрузки из меню игры. Образец экрана start (тема набора Golem.looks.theme и свой CSS
  // игры) читается getComputedStyle и разбирается здесь: фон: тёмные цвета карточки меню (средний),
  // иначе самый цветной тёмный из фона страницы и экрана; полоска: первый яркий цвет кнопки (фон,
  // рамка), заголовка или рамки карточки, заметный на фоне; текст: заголовок или текст карточки, если
  // читается, иначе белый. Меню набора без своих цветов или ничего тёмного: null, вид по умолчанию.
  const RGBA = /rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+)(%?))?\s*\)/g
  function colorsIn(s) {
    const out = []
    String(s || '').replace(RGBA, (m, r, g, b, a, pc) => { out.push({ c: [+r, +g, +b], a: a === undefined ? 1 : pc ? +a / 100 : +a }); return m })
    return out
  }
  const lumOf = (c) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) }
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])
  }
  const contrastOf = (a, b) => { const x = lumOf(a), y = lumOf(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
  const chromaOf = (c) => Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2])
  const same = (x, c, a) => !!x && x.c.every((v, i) => Math.abs(v - c[i]) < 1) && Math.abs(x.a - a) < 0.02
  function bootPalette(m) {
    if (!m || !m.card || !m.btn) return null
    const all = (x) => (x ? colorsIn(x.bg).concat(colorsIn(x.img)) : [])
    // Меню набора как есть: карточка rgba(22,24,38,.94), кнопка #ffd23f.
    if (same(colorsIn(m.card.bg)[0], [22, 24, 38], 0.94) && same(colorsIn(m.btn.bg)[0], [255, 210, 63], 1)) return null
    // Тёмные непрозрачные хотя бы наполовину, наложенные на чёрный (экран загрузки непрозрачный).
    const dark = (list) => list.filter((x) => x.a >= 0.5).map((x) => x.c.map((v) => v * x.a)).filter((c) => lumOf(c) <= 0.08)
    const plate = dark(all(m.card))
    const rest = dark(all(m.html).concat(all(m.screen)))
    const bg = plate.length ? [0, 1, 2].map((i) => plate.reduce((s, c) => s + c[i], 0) / plate.length)
      : rest.reduce((b, c) => (!b || chromaOf(c) > chromaOf(b) ? c : b), null)
    if (!bg) return null
    const picks = all(m.btn).concat(colorsIn(m.btn.line), colorsIn(m.title && m.title.fg), colorsIn(m.card.line))
    const acc = picks.find((x) => x.a >= 0.5 && chromaOf(x.c) >= 60 && contrastOf(x.c, bg) >= 3)
    const fg = colorsIn(m.title && m.title.fg).concat(colorsIn(m.card.fg)).find((x) => x.a >= 0.5 && contrastOf(x.c, bg) >= 4.5)
    return { bg: hexOf(bg), fg: fg ? hexOf(fg.c) : '#ffffff', accent: acc ? hexOf(acc.c) : '#ffd23f' }
  }
  // Невидимый образец экрана start в body: вычисленные цвета и сразу убрать. Наблюдатели игр
  // (MutationObserver) видят страницу уже без него.
  function menuSample() {
    const gcs = root.getComputedStyle
    if (!doc || !doc.body || typeof gcs !== 'function') return null
    const box = el('div', 'golem-ui golem-screen golem-start', doc.body)
    try {
      box.style.visibility = 'hidden'
      // Главное меню (golem-title.js): плашка цвета его полос, название и «Играть» как на экране.
      const t = G.title && !G.title.off && G.title.sample ? G.title.sample(box) : null
      const card = t ? t.card : el('div', 'golem-card', box), title = t ? t.title : el('div', 'golem-title', card), btn = t ? t.btn : el('button', 'golem-btn', card)
      const one = (e) => {
        const s = gcs.call(root, e)
        return { bg: s.backgroundColor, img: s.backgroundImage, fg: s.color, line: parseFloat(s.borderTopWidth) > 0 ? s.borderTopColor : '' }
      }
      return { html: one(doc.documentElement), screen: one(box), card: one(card), title: one(title), btn: one(btn) }
    } finally { box.remove() }
  }

  // Своя загрузка игры: <script>window.GOLEM_LOADING = { image, logo, title, bg, fg, accent }</script> до тега набора.
  // Всё необязательно: картинка на весь экран, знак картинкой вместо названия, цвета #rgb или #rrggbb.
  function bootOwn() {
    const o = root.GOLEM_LOADING
    if (!o || typeof o !== 'object') return null
    const hex = (v, d) => (typeof v === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v.trim()) ? v.trim() : d)
    const file = (v) => (typeof v === 'string' && v.trim() && !/^\s*javascript:/i.test(v) ? v.trim() : '')
    return { image: file(o.image), logo: file(o.logo), title: typeof o.title === 'string' ? o.title : '', pal: { bg: hex(o.bg, '#0d0f14'), fg: hex(o.fg, '#ffffff'), accent: hex(o.accent, '#ffd23f') } }
  }

  function bootInit() {
    if (!doc || doc.readyState !== 'loading' || REC) return null
    const fast = BOT || GTEST // бот и самопроверка ждут экран недолго: пределы короче, без минимума показа и ровных кадров
    const t0 = now()
    const S = { n: 0, done: 0, doneAtStart: 0, items: [], idleAt: t0, tStart: 0, tLoad: 0, error: false, titled: false, shownAt: 0, over: false, left: false, leaving: false, timer: 0, labelTimer: 0, settleTimer: 0, wait: null, bar: 0, fontHold: null, fontReady: null, tLoaded: 0, lastFrame: 0, runFrom: 0, after: 0, long: 0, maxFrame: 0, pal: null, sent: -1, sure: false, toned: false }
    const log = P.loading = { shown: false, t0: stamp(), tStart: null, tLoaded: null, t1: null, why: null, smooth: null, long: 0, maxFrame: 0, colors: null, pending: [] }
    css()
    const box = el('div', 'golem-ui golem-loading', doc.documentElement)
    const inner = el('div', 'golem-load-in', box)
    const own = bootOwn()
    if (own) {
      box.classList.add('golem-loading-own')
      let vars = '--glb:' + own.pal.bg + ';--glf:' + own.pal.fg + ';--gla:' + own.pal.accent
      if (own.image) {
        box.classList.add('golem-loading-pic')
        // Адрес от страницы: url() в переменной браузер считает от файла стилей.
        let u = own.image
        try { u = new root.URL(own.image, doc.baseURI || root.location.href).href } catch (_) {}
        vars += ';--gli:url(' + JSON.stringify(u) + ')'
      }
      box.style.cssText = vars
      if (own.logo) {
        const pic = el('img', 'golem-load-logo', inner)
        pic.alt = ''
        pic.src = own.logo
      }
    } else el('div', 'golem-load-mark', inner).textContent = 'GOLEM'
    const titleEl = el('div', 'golem-load-title', inner)
    const run = el('div', 'golem-load-run', inner)
    const wordEl = el('span', 'golem-load-word', run)
    el('span', 'golem-load-cur', run).textContent = '_'
    const fill = el('div', 'golem-load-fill', el('div', 'golem-load-bar', inner))
    // Название целиком до 80 знаков; длинное CSS обрезает многоточием во второй строке, а не на полуслове.
    const setTitle = (t) => { const s = String((own && own.title) || (t == null ? '' : t)).replace(/\s+/g, ' ').trim().slice(0, 80); if (s) titleEl.textContent = own && own.logo ? '' : s }
    const setWord = () => { wordEl.textContent = word('loading') }
    setTitle(doc.title)
    setWord()
    // Игра в кадре сайта (витрина посадки): письма странице вокруг, чтобы она показала обложку игры с
    // той же загрузкой: { golem: 'loading', p, tone, bg, fg, accent, title } при смене цветов и каждые
    // 5 % полоски, { golem: 'ready' } при уходе экрана. tone: цвета меню прочитаны; bg, fg, accent null:
    // вид по умолчанию.
    function post(msg) {
      if (!framed()) return
      const par = root.parent
      if (!par || par === root || typeof par.postMessage !== 'function') return
      try { par.postMessage(msg, '*') } catch (e) { warn('loading post', e) }
    }
    function tell(force) {
      if (S.left) return
      if (!force && S.bar < S.sent + LOAD.postStep && S.bar < 100) return
      S.sent = S.bar
      const p = S.pal
      post({ golem: 'loading', p: S.bar, tone: S.toned, bg: p ? p.bg : null, fg: p ? p.fg : null, accent: p ? p.accent : null, title: titleEl.textContent || '' })
    }
    // Цвета экрана всегда свои, Golem (Дима 09.12.2026): цвета меню игры больше не берём, экран не
    // перекрашивается на глазах. Странице вокруг пишем те же цвета Golem, tone сразу true.
    function colors() {
      if (S.left || S.toned) return
      S.toned = true
      S.pal = own ? own.pal : BOOT_GOLEM
      log.colors = own ? 'own' : 'golem'
      tell(true)
    }
    // Полоска только вперёд: до старта игры 0-60 % по готовым из всех начатых, после старта 60-95 %
    // по загрузкам, начатым после него (модели Musket Rush качаются уже после flow), 96 % пока ждём
    // ровных кадров, 100 % при уходе.
    function paint(p) {
      if (p == null) {
        const done = S.tStart ? S.done - S.doneAtStart : S.done
        const part = done + S.n ? done / (done + S.n) : 0
        p = Math.floor(S.tStart ? 60 + 35 * part : 60 * part)
      }
      if (p > S.bar) { S.bar = p; fill.style.width = (p >= 100 ? 100 : Math.floor(p / 5) * 5) + '%'; tell(false) }
    }
    // Одна загрузка в пути: +1 сейчас, −1 один раз при вызове end.
    function take(what, url) {
      if (S.over) return noop
      const item = { what: String(what || '').slice(0, 200), url: url || '', end: null }
      let open = true
      item.end = function () {
        if (!open) return
        open = false
        const i = S.items.indexOf(item)
        if (i >= 0) S.items.splice(i, 1)
        S.n--
        S.done++
        if (!S.n) S.idleAt = now()
        paint()
        check()
      }
      S.items.push(item)
      S.n++
      paint()
      return item.end
    }
    const fontsBusy = () => { try { return !!(doc.fonts && doc.fonts.status === 'loading') } catch (_) { return false } }
    // Шрифты в загрузке считаются одной загрузкой до fonts.ready.
    function watchFonts() {
      try {
        const f = doc.fonts
        if (S.over || S.fontHold || !fontsBusy() || f.ready === S.fontReady) return
        S.fontReady = f.ready
        S.fontHold = take('fonts')
        const done = () => { const e = S.fontHold; S.fontHold = null; if (e) e(); watchFonts() }
        Promise.resolve(f.ready).then(done, done)
      } catch (e) { warn('loading fonts', e) }
    }
    function limit() {
      let lim = t0 + (fast ? LOAD.botTotal : LOAD.total)
      if (S.tStart) lim = Math.min(lim, S.tStart + (fast ? LOAD.botStart : LOAD.afterStart))
      if (fast && S.tLoad) lim = Math.min(lim, S.tLoad + LOAD.botLoad)
      return lim
    }
    // Проверка готовности; если рано, таймер на ближайший миг, когда ответ может смениться.
    function check() {
      if (S.over) return
      stopTimer(S.timer)
      S.timer = 0
      watchFonts()
      const t = now(), lim = limit()
      if (t >= lim) return finish('timeout')
      const idle = !S.n && !fontsBusy()
      if (idle && S.error && !S.tStart) return finish('error')
      let at = lim
      if (idle && S.tStart) {
        const r = Math.max(S.idleAt, S.tStart) + LOAD.quiet
        if (t >= r) return finish('ready')
        at = Math.min(at, r)
      } else if (idle && S.tLoad) {
        const r = Math.max(S.idleAt + LOAD.quiet, S.tLoad + LOAD.noStartLoad)
        if (t >= r) return finish('no-start')
        at = Math.min(at, r)
      }
      S.timer = setTimeout(safe('loading', check), Math.max(0, at - t))
    }
    // Шаг 1 кончился: загрузки готовы (или вышел предел). Меню строится сейчас, под экраном загрузки:
    // и оно, и то, что игра делает при его показе (картинка меню, своя сцена), успевают нарисоваться.
    function finish(why) {
      if (S.over) return
      S.over = true
      stopTimer(S.timer)
      S.tLoaded = now()
      log.tLoaded = stamp()
      log.why = why
      log.pending = S.items.map((i) => i.what).filter(Boolean).slice(0, 5)
      try { if (S.po) S.po.disconnect() } catch (_) {}
      paint(96)
      const w = S.wait
      S.wait = null
      if (w) ready(() => { try { build('start', w.o, w.resolve, w.promise) } catch (e) { warn('screens', e); w.resolve() } })
      if (fast) { log.smooth = 'fast'; goLeave(); return }
      box.classList.add('golem-loading-warm')
      S.after = 0
      S.settleTimer = setTimeout(safe('loading', settled), LOAD.settle)
    }
    // Меню игры ещё проявляется: идёт конечная CSS-анимация или переход (картина меню Musket Rush гаснет
    // в видимую за 0,5 с, и её картинка рисуется на видеокарте посреди этого). Бесконечные (перелив,
    // медленный дрейф фона) и свои у набора (экран загрузки, появление карточки меню) не в счёт.
    function menuMoving() {
      try {
        if (typeof doc.getAnimations !== 'function') return false
        return doc.getAnimations().some((a) => {
          if (a.playState !== 'running' || /^golem-/.test(a.animationName || '')) return false
          const fx = a.effect, el = fx && fx.target
          if (el && el.closest && el.closest('.golem-loading')) return false
          const end = fx && fx.getComputedTiming ? fx.getComputedTiming().endTime : Infinity
          return end > 0 && end < Infinity
        })
      } catch (_) { return false }
    }
    // Шаг 2: кадры ровные (последние 250 мс ни одного длиннее 50 мс, после конца загрузок не меньше
    // трёх кадров), меню игры не проявляется, или вышло 4 с. Скрытая вкладка кадров не даёт: тогда
    // уходит по пределу.
    function settled() {
      if (!S.over || S.leaving || S.left) return
      const smooth = S.after >= LOAD.framesAfter && S.runFrom > 0 && S.lastFrame - S.runFrom >= LOAD.smooth && !menuMoving()
      if (!smooth && now() < S.tLoaded + LOAD.settle) return
      log.smooth = smooth ? 'ok' : 'cap'
      goLeave()
    }
    function goLeave() {
      S.leaving = true
      stopTimer(S.settleTimer)
      stopTimer(S.labelTimer)
      paint(100)
      const hold = !fast && S.shownAt ? S.shownAt + (own ? LOAD.ownShow : LOAD.minShow) - now() : 0
      if (hold > 0) setTimeout(safe('loading', leave), hold)
      else leave()
    }
    function leave() {
      S.left = true
      log.t1 = stamp()
      box.classList.add('golem-loading-out')
      setTimeout(() => { try { box.remove() } catch (_) {} }, LOAD.fade)
      post({ golem: 'ready' })
    }
    S.labelTimer = setTimeout(safe('loading', () => {
      if (S.leaving || S.left) return
      S.shownAt = now()
      log.shown = true
      box.classList.add('golem-loading-on')
    }), LOAD.label)

    // Счёт загрузок без правки игр: обёртки зовут то, что стояло до них. data: и blob: не считаем.
    // Звук тоже: музыка весит мегабайты (у игр по 5 треков сразу), а играть можно и без неё, она
    // заиграет, когда докачается. Иначе каждая игра с музыкой держала бы экран до предела 8 с.
    const counted = (u) => typeof u === 'string' && u !== '' && !/^\s*(data|blob):/i.test(u) &&
      !/\.(mp3|ogg|oga|m4a|wav|opus|aac|flac|weba)([?#]|$)/i.test(u)
    const abs = (u) => {
      try { return new root.URL(u, root.location.href).href.replace(/#.*$/, '') } catch (_) { return String(u).replace(/#.*$/, '') }
    }
    // Ответ fetch: загрузка кончается чтением тела, записью о ресурсе или через 10 с после заголовков.
    function bodyWatch(res, end) {
      if (!res || typeof res !== 'object') return end()
      ;['arrayBuffer', 'blob', 'json', 'text', 'formData', 'bytes'].forEach((m) => {
        const f = res[m]
        if (typeof f !== 'function') return
        try { res[m] = function () { const p = f.apply(res, arguments); Promise.resolve(p).then(end, end); return p } } catch (_) {}
      })
      setTimeout(end, LOAD.bodyWait)
    }
    try {
      const nf = root.fetch
      if (typeof nf === 'function') {
        root.fetch = function (input) {
          let u = ''
          try { u = input && typeof input === 'object' && typeof input.url === 'string' ? input.url : String(input) } catch (_) {}
          if (S.over || !counted(u)) return nf.apply(this, arguments)
          const url = abs(u)
          const end = take(url, url)
          let p
          try { p = nf.apply(this, arguments) } catch (e) { end(); throw e }
          return Promise.resolve(p).then((res) => { bodyWatch(res, end); return res }, (e) => { end(); throw e })
        }
      }
    } catch (e) { warn('loading fetch', e) }
    try {
      const X = root.XMLHttpRequest && root.XMLHttpRequest.prototype
      if (X && typeof X.open === 'function' && typeof X.send === 'function') {
        const urls = new WeakMap(), open = X.open, send = X.send
        X.open = function (m, u) { try { urls.set(this, String(u)) } catch (_) {} return open.apply(this, arguments) }
        X.send = function () {
          const u = urls.get(this)
          if (!S.over && counted(u)) {
            const url = abs(u), end = take(url, url)
            try { this.addEventListener('loadend', end) } catch (_) { end() }
            try { return send.apply(this, arguments) } catch (e) { end(); throw e }
          }
          return send.apply(this, arguments)
        }
      }
    } catch (e) { warn('loading xhr', e) }
    try {
      const I = root.HTMLImageElement && root.HTMLImageElement.prototype
      const d = I && Object.getOwnPropertyDescriptor(I, 'src')
      if (d && d.set && d.configurable) {
        Object.defineProperty(I, 'src', Object.assign({}, d, {
          set(v) {
            const u = String(v)
            if (!S.over && counted(u)) {
              const url = abs(u), end = take(url, url)
              try { this.addEventListener('load', end, { once: true }); this.addEventListener('error', end, { once: true }) } catch (_) { end() }
            }
            return d.set.call(this, v)
          },
        }))
      }
    } catch (e) { warn('loading img', e) }
    // Запись о ресурсе приходит, когда файл пришёл целиком (three.js читает тело потоком, мимо обёрток).
    try {
      if (typeof root.PerformanceObserver === 'function') {
        S.po = new root.PerformanceObserver((list) => {
          try {
            list.getEntries().forEach((e) => {
              const u = String(e.name || '').replace(/#.*$/, '')
              for (let i = 0; i < S.items.length; i++) if (S.items[i].url === u) { S.items[i].end(); break }
            })
          } catch (_) {}
        })
        try { S.po.observe({ type: 'resource', buffered: false }) } catch (_) { S.po.observe({ entryTypes: ['resource'] }) }
      }
    } catch (e) { warn('loading observer', e) }
    try { if (doc.fonts && doc.fonts.addEventListener) on(doc.fonts, 'loading', watchFonts) } catch (_) {}
    // Стили игры в <head> к DOMContentLoaded на месте: цвета меню видны.
    on(doc, 'DOMContentLoaded', () => { if (!S.titled) setTitle(doc.title); setWord(); S.sure = true; colors() })
    on(root, 'load', () => { S.tLoad = now(); check() })
    check()
    tell(true)
    return {
      // Экран загрузки на месте (до ухода).
      holds: () => !S.left,
      // Первый экран start ждёт конца загрузок (шаг 1).
      holdsMenu: () => !S.over,
      // Кадр набора (requestAnimationFrame): длинный кадр начинает ровный отрезок заново.
      frame(t) {
        if (S.left) return
        // Стили игры в <head> уже на месте, body появился: цвета меню видны раньше DOMContentLoaded
        // (у 3D-игр он ждёт three.js и модули игры).
        if (!log.colors && doc.body) colors()
        const dt = S.lastFrame ? t - S.lastFrame : 0
        S.lastFrame = t
        if (!(dt > 0)) { if (!S.runFrom) S.runFrom = t; return }
        if (dt > LOAD.frameMax) {
          S.runFrom = t
          log.long = ++S.long
          if (dt > S.maxFrame) { S.maxFrame = dt; log.maxFrame = Math.round(dt) }
        }
        if (S.over) { S.after++; settled() }
      },
      colors,
      // Игра дошла до меню: Golem.flow или первый экран.
      started(title) {
        if (title != null && title !== '') { S.titled = true; setTitle(title) }
        setWord()
        if (S.tStart || S.over) return
        S.tStart = now()
        S.doneAtStart = S.done
        log.tStart = stamp()
        paint()
        S.sure = true
        colors()
        check()
      },
      // Первый экран start ждёт конца загрузок; повторный вызов получает то же обещание.
      waiting: () => S.wait,
      defer(w) { S.wait = w },
      hold(p) {
        if (S.over) return
        const end = take('Golem.loading')
        try { Promise.resolve(p).then(end, end) } catch (_) { end() }
      },
      error() { S.error = true; check() },
    }
  }
  // Golem.loading(promise): держит экран загрузки до исхода обещания (import(), new Audio, долгая
  // сборка уровня) и возвращает его же; после готовности ничего не показывает.
  G.loading = safe('loading', (p) => { if (boot) boot.hold(p); return p }, (p) => p)
  Object.defineProperty(G.loading, '_lib', { value: { bootPalette, colorsIn, LOAD, BOOT_GOLEM } })

  // ---------- запуск ----------

  try {
    if (doc) {
      page()
      try { boot = bootInit() } catch (e) { warn('loading', e) }
      measure()
      keepLast()
      gestures()
      vibrateShim()
      glWatch()
      hidden = doc.visibilityState === 'hidden'
      on(root, 'resize', queueResize)
      on(root, 'orientationchange', () => { queueResize(); setTimeout(queueResize, 300) })
      if (root.visualViewport) on(root.visualViewport, 'resize', queueResize)
      // Ошибки вне Golem.loop (свой цикл Phaser/three, обработчики, промисы) тоже в журнал бота.
      on(root, 'error', (e) => {
        const at = e.filename ? 'at ' + e.filename + ':' + (e.lineno || 0) + ':' + (e.colno || 0) : ''
        logError('window', e.error || e.message || e, (e.error && stackOf(e.error)) || at)
        if (boot) boot.error() // экрана сбоя у набора нет: загрузка уходит, как только в пути ноль
      })
      on(root, 'unhandledrejection', (e) => logError('promise', e.reason))
      on(doc, 'visibilitychange', () => {
        hidden = doc.visibilityState === 'hidden'
        lastT = 0
        if (hidden) { releaseAll(); audioSleep() } else audioWake()
        if (!hidden && WAKE.want) wakeSet(true) // браузер отпустил «экран не гаснет» на скрытой вкладке
      })
      // Уход со страницы и возврат из кэша (bfcache, сворачивание на iOS): так же, как скрытая вкладка.
      on(root, 'pagehide', () => { releaseAll(); audioSleep() })
      on(root, 'pageshow', () => { lastT = 0; if (doc.visibilityState !== 'hidden') audioWake() })
      // Тег viewport игры после набора и поля выреза, когда есть body.
      ready(() => { fixViewport(); measureSafe(); if (insets.top || insets.right || insets.bottom || insets.left) queueResize() })
      raf(tick)
    }
  } catch (e) { warn('init', e) }

  root.Golem = G
  try { root.__golemProbe = P } catch (e) { warn('probe', e) }
})(typeof window !== 'undefined' ? window : this)
