/*
 * genre-topdown-hooks.js: свой код агента к движку жанра (js/extra.js). Дима 26.11.2026: бюджет, который
 * сберегает движок, идёт на то, что делает игру игрой этого человека: свой вид героя и врагов, предметы
 * сеттинга, своя механика. Общий порядок у всех движков жанров (модель учит его один раз):
 *
 *   const game = topdown({ theme: THEME })   // так же behind
 *   game.ready                     Promise: сцена собрана (здесь уже выполнен)
 *   game.on(name, fn) -> off       событие с данными; общие start level win lose pause + свои у движка
 *   game.every(fn)                 fn(dt, s) на каждом шаге игры (тот же шаг, что у движка: под ботом и на
 *                                  виртуальных часах), s = game.state()
 *   game.state()                   снимок только для чтения, простые данные: hero { x, y, z, hp }, score, level,
 *                                  time + своё у движка
 *   game.zone({ x, z, r }, enter, leave) -> off   зона-круг на полу (как Area3D в Godot): enter(s), когда герой
 *                                  вошёл, leave(s), когда вышел; считает движок, свой код расстояния не меряет
 *   game.add(obj, at)              THREE.Object3D, L.model(...) или список деталей в точке { x, z }; добавленное
 *                                  во время забега убирается со сменой уровня и при новом забеге
 *   game.act.<глагол>(...)         действия движка (score heal damage spawn give say win lose + свои)
 *   game.hud.line(id, text)        своя строка на экране (тот же id обновляет её, пустой текст убирает)
 *
 * Здесь общее ядро двух 3D-движков (genre-topdown.js и genre-behind.js; genre-behind.js берёт его отсюда):
 * подписки и шаг, ошибки чужих обработчиков ловятся и пишутся в консоль (игра идёт дальше), снимок замораживается,
 * детали своих фигур проверяются (cleanModel), фигура строится с запасным видом (figure), добавленное в сцену
 * помнится и убирается на новом уровне (makeAdder). Без DOM и three: тот же код в браузере и в тестах на node.
 */
export const COMMON_EVENTS = ['start', 'level', 'win', 'lose', 'pause']
// Формы деталей L.model (как в описании набора).
export const PART_SHAPES = ['ball', 'dome', 'cone', 'cyl', 'box', 'torus', 'oct', 'rock', 'star', 'half']

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const fin = (v) => typeof v === 'number' && isFinite(v)
const hex = (v) => (typeof v === 'string' && /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v.trim()) ? v.trim() : undefined)

// Свой вид из деталей L.model: [форма, цвет, полуразмер, место, поворот?, свечение?], не больше 24 деталей.
// Битая деталь пропускается с замечанием; ни одной целой: null (движок берёт вид по умолчанию).
export function cleanModel(raw, warn, where) {
  if (raw === undefined || raw === null) return null
  if (!Array.isArray(raw)) { warn(where + ': model must be a list of parts'); return null }
  const v3 = (a, d) => (Array.isArray(a) && a.length === 3 && a.every(fin) ? a.map((x) => Math.max(-4, Math.min(4, x))) : d)
  const out = []
  for (const p of raw.slice(0, 24)) {
    if (!Array.isArray(p) || !PART_SHAPES.includes(p[0]) || !hex(p[1])) { warn(where + ': bad part skipped'); continue }
    const size = v3(p[2], null), at = v3(p[3], [0, 0, 0])
    if (!size) { warn(where + ': part without size skipped'); continue }
    out.push([p[0], hex(p[1]), size.map(Math.abs), at, v3(p[4], null), fin(p[5]) ? Math.max(0, Math.min(1, p[5])) : 0])
  }
  if (!out.length) warn(where + ': no valid parts, default look used')
  return out.length ? out : null
}

// Фигура: своя из деталей (play() пустой, userData.model) или персонаж набора; сломалась сборка: персонаж.
export function figure(L, look, model, tag = 'genre') {
  if (model) {
    try {
      const m = L.model(model)
      m.play = () => m
      m.userData.model = true
      return m
    } catch (err) { console.warn('[' + tag + '] model: ' + (err && err.message) + ', default look used') }
  }
  return L.character({ ...look })
}

// Точка { x, z } (y по желанию), [x, z] или [x, y, z]: числа или null.
export function pointOf(at) {
  if (Array.isArray(at)) {
    if (at.length === 2 && at.every(fin)) return { x: at[0], z: at[1] }
    if (at.length === 3 && at.every(fin)) return { x: at[0], y: at[1], z: at[2] }
    return null
  }
  if (!isObj(at) || !fin(at.x) || !fin(at.z)) return null
  return fin(at.y) ? { x: at.x, y: at.y, z: at.z } : { x: at.x, z: at.z }
}

// Текст для экрана из чужого кода: строка без разметки, не длиннее max.
export function lineText(v, max = 80) {
  if (v === undefined || v === null) return ''
  return String(v).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max)
}

// Простые данные только для чтения: объект и вложенные заморожены.
export function frozen(v) {
  if (v && typeof v === 'object' && !Object.isFrozen(v)) { for (const k of Object.keys(v)) frozen(v[k]); Object.freeze(v) }
  return v
}

// Подписки и шаг. tag: имя движка в сообщениях консоли; own: свои события движка (не больше 10).
export function makeHooks(tag, own = []) {
  const names = COMMON_EVENTS.concat(own)
  const subs = Object.create(null)
  for (const n of names) subs[n] = []
  const ticks = [], zones = [], fails = new Map()
  // Ошибка чужого кода: в консоль (первые три на обработчик), игра идёт дальше.
  function call(fn, where, a, b) {
    try { fn(a, b) } catch (err) {
      const n = (fails.get(fn) || 0) + 1
      fails.set(fn, n)
      if (n <= 3) console.error('[' + tag + '] extra ' + where + (n === 3 ? ' (next errors of this handler are hidden)' : '') + ':', err)
    }
  }
  const off = (list, fn) => () => { const i = list.indexOf(fn); if (i >= 0) list.splice(i, 1) }
  return {
    names,
    on(name, fn) {
      const list = typeof name === 'string' ? subs[name] : undefined
      if (!list) { console.warn('[' + tag + '] on: unknown event "' + String(name).slice(0, 30) + '"; events: ' + names.join(' ')); return () => {} }
      if (typeof fn !== 'function') { console.warn('[' + tag + '] on(' + name + '): a function is expected'); return () => {} }
      list.push(fn)
      return off(list, fn)
    },
    every(fn) {
      if (typeof fn !== 'function') { console.warn('[' + tag + '] every: a function is expected'); return () => {} }
      ticks.push(fn)
      return off(ticks, fn)
    },
    // Зона-круг { x, z, r } (в движке 2D { x, y, r }): enter(s), когда герой из снимка вошёл, leave(s), когда вышел
    // (на 0,15 дальше края: на границе не мигает). Нужна хотя бы одна функция. -> off.
    zone(at, enter, leave) {
      const z = at && typeof at === 'object' ? { x: at.x, z: fin(at.z) ? at.z : at.y, r: at.r } : null
      if (!z || !fin(z.x) || !fin(z.z) || !fin(z.r) || !(z.r > 0)) { console.warn('[' + tag + '] zone: { x, z, r } with r > 0 is expected'); return () => {} }
      if (typeof enter !== 'function' && typeof leave !== 'function') { console.warn('[' + tag + '] zone: a function (enter, leave) is expected'); return () => {} }
      z.enter = typeof enter === 'function' ? enter : null; z.leave = typeof leave === 'function' ? leave : null; z.on = false
      zones.push(z)
      return off(zones, z)
    },
    has: (name) => !!subs[name] && subs[name].length > 0,
    // data: свежий объект простых данных (замораживается).
    emit(name, data) {
      const list = subs[name]
      if (!list || !list.length) return
      const d = frozen(data || {})
      for (const fn of list.slice()) call(fn, 'on(' + name + ')', d)
    },
    // Шаг игры: state() снимок один на шаг для всех every; нулевой шаг (стоп-кадр) пропускается.
    tick(dt, state) {
      if ((!ticks.length && !zones.length) || !(dt > 0)) return
      const s = frozen(state())
      const h = zones.length && s ? s.hero : null
      if (h && fin(h.x)) {
        const hz = fin(h.z) ? h.z : h.y
        for (const z of zones.slice()) {
          const d = Math.hypot(h.x - z.x, hz - z.z), on = z.on ? d <= z.r + 0.15 : d <= z.r
          if (on === z.on) continue
          z.on = on
          const fn = on ? z.enter : z.leave
          if (fn) call(fn, 'zone', s)
        }
      }
      for (const fn of ticks.slice()) call(fn, 'every', dt, s)
    },
  }
}

// Прогон событий шага: отклик движка (feel) и события своего кода (relay: событие движка -> [имя, данные]),
// затем every; события, что действия своего кода добавили в тот же список, проходят тут же.
// Обработчик, что действием поднимает своё же событие (взрыв на взрыв), не вешает игру: после MAX событий за
// шаг своему коду в этом шаге больше не сообщаем (одна ошибка в консоль).
const MAX_EVENTS = 600
export function makePump(hooks, relay, state, tag = 'genre') {
  let sent = 0, told = false
  function run(evs, from, feel) {
    for (let i = from; i < evs.length; i++) {
      const e = evs[i]
      if (feel && i < MAX_EVENTS * 2) feel(e)
      if (sent >= MAX_EVENTS) { if (!told) { told = true; console.error('[' + tag + '] extra: too many events in one step (an action raises its own event again?); the rest of this step is not sent') } continue }
      let r = null
      try { r = relay(e) } catch (err) { console.warn('[' + tag + '] event ' + (e && e.type), err) }
      if (r) { sent++; hooks.emit(r[0], r[1]) }
    }
    return evs.length
  }
  return function pump(evs, dt, feel) {
    sent = 0
    const n = run(evs, 0, feel)
    hooks.tick(dt, state)
    return run(evs, n, feel)
  }
}

// Добавленное своим кодом в сцену. До первого забега: насовсем (убранство); во время забега: до нового уровня.
// Без L (тесты на node): список деталей проверяется, вместо фигуры запись { parts, position }.
export function makeAdder(L, tag = 'genre') {
  const temp = new Set(), added = []
  let running = false
  function add(obj, at) {
    let o = obj
    if (Array.isArray(obj)) {
      const warns = []
      const parts = cleanModel(obj, (w) => warns.push(w), 'add')
      if (warns.length) console.warn('[' + tag + '] ' + warns.join('; '))
      if (!parts) return null
      if (!L) o = { parts, position: { x: 0, y: 0, z: 0 } }
      else { try { o = L.model(parts, { add: false }) } catch (err) { console.warn('[' + tag + '] add:', err); return null } }
    } else if (!o || !o.isObject3D) { console.warn('[' + tag + '] add: a THREE.Object3D, L.model(...) or a list of parts is expected'); return null }
    const p = pointOf(at)
    if (at !== undefined && !p) console.warn('[' + tag + '] add: at { x, z } is expected')
    if (p) { o.position.x = p.x; o.position.z = p.z; if (p.y !== undefined) o.position.y = p.y }
    if (L && o.parent !== L.scene) L.scene.add(o)
    if (running) temp.add(o)
    added.push(o)
    return o
  }
  // Новый уровень или новый забег: добавленное в прошлом забеге уходит из сцены.
  function level() {
    for (const o of temp) { if (L) L.remove(o); const i = added.indexOf(o); if (i >= 0) added.splice(i, 1) }
    temp.clear()
    running = true
  }
  return { add, level, get added() { return added.slice() } }
}

// Строки своего кода на экране: id -> текст; draw(list) перерисовывает (без DOM в тестах: только список).
export function makeLines(draw) {
  const map = new Map()
  return {
    line(id, text) {
      const key = lineText(id, 24)
      if (!key) return
      const t = lineText(text)
      if (!t) map.delete(key); else map.set(key, t)
      if (draw) draw([...map.values()])
    },
    get lines() { return Object.fromEntries(map) },
    clear() { map.clear(); if (draw) draw([]) },
  }
}

// Общие части API движка: ready, on, every, state, add, act, hud.line.
export function extendApi(api, { hooks, state, act, adder, lines }) {
  api.ready = Promise.resolve(api)
  api.on = hooks.on
  api.every = hooks.every
  api.zone = hooks.zone
  api.state = () => frozen(state())
  api.add = adder.add
  api.act = Object.freeze({ ...act })
  if (!api.hud) api.hud = {}
  api.hud.line = lines.line
  return api
}

// Обвязка движка для своего кода: один путь в браузере и в тестах на node.
//   x: { events, relay(e), state(), act } движка (genre-topdown-extend.js, genre-behind-extend.js)
//   o: { L (сцена; без него записи вместо фигур), lines (строки экрана; без них только список) }
//   step(dt, inp, feel): шаг игры, отклик feel(e) на каждое событие, события и every своего кода
//   begin(at): новый забег (добавленное в прошлом уходит, start и level); pause(on); attach(api)
export function wireExtend(tag, sim, x, o = {}) {
  const hooks = makeHooks(tag, x.events)
  const adder = makeAdder(o.L || null, tag)
  const lines = o.lines || makeLines()
  const pump = makePump(hooks, x.relay, x.state, tag)
  let done = 0, paused = false
  return {
    hooks, adder, lines,
    step(dt, inp, feel) {
      // Один список событий на шаг (sim.events): то, что свой код добавил между шагами (таймер, нажатие),
      // проходит до того, как шаг его очистит.
      const list = sim.events
      const late = list && list.length > done ? list.slice(done) : null
      const evs = sim.step(dt, inp)
      if (late) evs.unshift(...late)
      done = pump(evs, dt, feel)
      return evs
    },
    begin(at) {
      done = 0
      adder.level()
      hooks.emit('start', { level: 1, focus: at || '' })
      hooks.emit('level', { n: 1, focus: at || '' })
    },
    pause(on) { if (!!on === paused) return; paused = !!on; hooks.emit('pause', { on: paused }) },
    attach: (api) => extendApi(api, { hooks, state: x.state, act: x.act, adder, lines }),
  }
}
